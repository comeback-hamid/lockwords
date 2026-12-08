import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { api } from '@/auth/boot';
import { getMe } from '@/auth/me-store';

import * as kaiPictures from './kai-files';
import { checkWidgets } from './installed';
import widget from './lockwords-widget';
import { savedPictures, savePictures } from './pictures';
import { plantFiles } from './plant-files';
import { toTimeline, type KaiFiles, type TimelineEntry } from './timeline';

const NO_KAI: KaiFiles = { greeting: '', idle: '', thinking: '', speaking: '', celebrate: '' };
// How long the words wait for new pictures. After that they go out with the pictures saved already, and the
// timeline is written again when the downloads are done.
const PICTURE_WAIT_MS = 1500;

// Writing a timeline makes iOS draw the widget again from the start, so the same timeline is never written twice
// (it was written every time the app came to the front; batch 0, 2026-12-08).
let written: string | null = null;
function write(entries: TimelineEntry[], now: Date) {
  const key = JSON.stringify(entries.map((e) => [e.date.getTime(), e.props]));
  if (key === written) return;
  widget.updateTimeline(entries);
  written = key;
  setShownUrl(entries.findLast((e) => e.date.getTime() <= now.getTime())?.props.url ?? null);
}

// Hands the server's plan to the widget. The widget cannot ask the server itself, so this runs when the app
// starts, when it comes back to the front, and after a review round. It never throws and never shows an error:
// with no connection the widget keeps what it had.
export async function syncWidget(now = new Date()): Promise<void> {
  if (Platform.OS !== 'ios' || !getMe()) return; // the widget is iOS only
  try {
    const plan = await api.fetchWidgetPlan();
    // Without Kai's pictures the words still go to the widget.
    const kai = await kaiPictures.kaiFiles().catch(() => NO_KAI);
    // The home screen widgets: Kai in color and the word pictures. Without them the words still go out.
    const color = await Promise.resolve().then(() => kaiPictures.kaiColorFiles()).catch(() => undefined);
    // V3: the plant stage icons. Without them the words still go out, with no plant.
    const plants = await Promise.resolve().then(() => plantFiles()).catch(() => undefined);
    const saving = Promise.resolve().then(() => savePictures(plan.slots)).catch(() => null);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<'late'>((r) => (timer = setTimeout(() => r('late'), PICTURE_WAIT_MS)));
    const first = await Promise.race([saving, late]);
    clearTimeout(timer);
    if (first !== 'late') {
      write(toTimeline(plan, now, kai, { color, plants, pictures: first ?? {} }), now);
      return;
    }
    // Slow downloads: the words now, with the pictures on the phone already; the rest when they are saved.
    let onPhone: Record<string, string> = {};
    try {
      onPhone = savedPictures(plan.slots);
    } catch {
      // No pictures this time.
    }
    write(toTimeline(plan, now, kai, { color, plants, pictures: onPhone }), now);
    void saving.then((pictures) => {
      if (pictures) write(toTimeline(plan, now, kai, { color, plants, pictures }), now);
    });
  } catch {
    // The widget keeps its last timeline.
  }
}

// Delete account: the widget forgets the learner's words now (it shows "No hard words"), and their pictures are deleted.
export async function clearWidget(now = new Date()): Promise<void> {
  if (Platform.OS !== 'ios') return;
  const kai = await kaiPictures.kaiFiles().catch(() => NO_KAI);
  const color = await Promise.resolve().then(() => kaiPictures.kaiColorFiles()).catch(() => undefined);
  await savePictures([]).catch(() => ({}));
  write(toTimeline({ slots: [], endsAt: null }, now, kai, { color, pictures: {} }), now);
  setShownUrl(null);
}

// Dev builds only: where a tap on the widget would go right now. The Maestro flow reads it, because it cannot tap a
// widget on the lock screen.
let shownUrl: string | null = null;
const urlListeners = new Set<() => void>();
function setShownUrl(url: string | null) {
  shownUrl = url;
  urlListeners.forEach((l) => l());
}
export function useWidgetUrl() {
  return useSyncExternalStore((l) => (urlListeners.add(l), () => urlListeners.delete(l)), () => shownUrl, () => shownUrl);
}

// Called once from the root layout, after the session is there.
// It also asks iOS which widgets are on the phone (src/widgets/installed.ts).
export function startWidgetSync(): () => void {
  void syncWidget();
  void checkWidgets();
  const sub = AppState.addEventListener('change', (state) => {
    if (state !== 'active') return;
    void syncWidget();
    void checkWidgets();
  });
  return () => sub.remove();
}
