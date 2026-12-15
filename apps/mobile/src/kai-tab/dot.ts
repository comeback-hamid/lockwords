import { useSyncExternalStore } from 'react';

import { track } from '@/analytics';
import { trackOneCopy } from '@/analytics/seen';
import type { KaiOpener } from '@/api/client';
import { api } from '@/auth/boot';
import * as SecureStore from '@/platform/key-store';

// Kai chat step 1 (Hamid, 2026-12-14; docs/product.md 7.3a, docs/v2/contract.md 13d): the dot on the Kai tab for the
// daily note. The server says how today's note is doing (`note` of GET /v1/kai/dot): `ready` = made and not read, so
// the dot is on. Opening the Kai tab reads it (the server hears `tab_opened`). A failed request changes nothing.
// The tab layout adds Kai's unread message after a round and hides the dot while the Kai tab is on screen.
export const DOT_AGAIN_MS = 10_000; // the note is still being made: one more ask after this

let ready = false;
let again: ReturnType<typeof setTimeout> | null = null;
let asks = 0; // a slow answer must not undo a newer one
const listeners = new Set<() => void>();
const set = (next: boolean) => {
  if (ready === next) return;
  ready = next;
  listeners.forEach((l) => l());
};
const stopAgain = () => {
  if (again) clearTimeout(again);
  again = null;
};

// Asks the server. `retry: false` is the second ask of a note that was still being made: it never plans a third.
export async function loadKaiDot(retry = true): Promise<void> {
  const mine = ++asks;
  if (retry) stopAgain();
  try {
    const answer = await api.fetchKaiDot();
    if (mine !== asks || !answer) return;
    // A server from before the note has no `note` field: no dot for the opener, as before.
    set(answer.note === 'ready');
    if (answer.note === 'making' && retry) again = setTimeout(() => void loadKaiDot(false), DOT_AGAIN_MS);
  } catch {
    // offline, or the server is down: the dot stays as it was
  }
}

// The Kai tab is on screen: today's note is read.
export function kaiNoteRead() {
  asks++; // an answer still on its way was asked before the tab opened
  stopAgain();
  set(false);
}

// Whether today's note waits. A hook reads it from the store it subscribes to (the React Compiler keeps a plain call's
// first value: __tests__/practice-clock-compiler.test.ts).
export function useKaiNoteReady() {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => ready, () => ready);
}

// Counted: the dot was put on the tab, and why.
export function dotShown(why: 'note' | 'notice') {
  trackOneCopy('kai_dot_shown', { why });
}

// Counted once per note: the Kai tab showed today's note. The note's id is kept on the phone, so opening the tab
// again that day, or starting the app again, does not count it twice.
export const NOTE_SHOWN_KEY = 'lockwords.kaiOpenerSeen'; // listed in SECURE_KEYS (it was free since 2026-12-08)
let shownId: string | null = null;
export async function noteShown(opener: NonNullable<KaiOpener['opener']>) {
  if (opener.kind !== 'note' || shownId === opener.id) return;
  const before = shownId;
  shownId = opener.id;
  if (before === null && (await SecureStore.getItemAsync(NOTE_SHOWN_KEY).catch(() => null)) === opener.id) return;
  track('kai_note_shown', { note_kind: opener.noteKind ?? null, asks: opener.asks ?? false });
  await SecureStore.setItemAsync(NOTE_SHOWN_KEY, opener.id).catch(() => {});
}

// Delete account and tests.
export function forgetKaiDot() {
  asks++;
  stopAgain();
  shownId = null;
  set(false);
}
