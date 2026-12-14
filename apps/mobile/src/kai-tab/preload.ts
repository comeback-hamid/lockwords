import type { KaiChat, KaiOpener } from '@/api/client';
import { api } from '@/auth/boot';

import { forgetKaiLines, loadKaiLines } from './own-lines';

// Batch 0 (Hamid, 2026-12-08, G27): the Kai tab opens with no typing dots. The tabs read the chat and today's opener
// ahead (when the tabs show, when another tab opens, when the app comes to the front), so Kai already knows what to say
// when the learner opens the tab. The server makes the day's opener once; reading it again is cheap.
// Kept in memory only, a few minutes; the Kai tab takes each part once.
export const PRELOAD_FRESH_MS = 5 * 60 * 1000;

type Kept<T> = { value: T; at: number } | null;
let chat: Kept<KaiChat> = null;
let opener: Kept<KaiOpener> = null;
let running: Promise<void> | null = null;
// A read still on its way when the kept parts are forgotten is not kept either.
let generation = 0;

const fresh = <T>(k: Kept<T>, now: number) => (k && now - k.at < PRELOAD_FRESH_MS ? k.value : null);

// Reads the chat and the opener; a failed read keeps nothing (the tab then reads them itself, as before).
export function preloadKai(now = () => Date.now()): Promise<void> {
  if (running) return running;
  const mine = generation;
  running = Promise.resolve()
    // Kai's own lines too (2026-12-14): read once, so they are here before the tab says one.
    .then(() => Promise.allSettled([api.fetchKaiChat(), api.fetchKaiOpener(), loadKaiLines()]))
    .then(([c, o]) => {
      if (mine !== generation) return;
      if (c.status === 'fulfilled') chat = { value: c.value, at: now() };
      if (o.status === 'fulfilled') opener = { value: o.value, at: now() };
    })
    .catch(() => {})
    .finally(() => {
      running = null;
    });
  return running;
}

// The kept chat, once. null = nothing fresh: read it from the server.
export function takePreloadedChat(now = Date.now()) {
  const value = fresh(chat, now);
  chat = null;
  return value;
}

// The kept opener, once. A read that is still running is waited for (it is already on its way).
export async function takePreloadedOpener(now = () => Date.now()) {
  if (running) await running;
  const value = fresh(opener, now());
  opener = null;
  return value;
}

// Delete account, the end of onboarding (a read before it had no profile: no own language, the default switch) and tests.
export function forgetPreloadedKai() {
  generation += 1;
  forgetKaiLines();
  chat = null;
  opener = null;
  running = null;
}
