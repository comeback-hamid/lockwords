import { useSyncExternalStore } from 'react';

import { api } from '@/auth/boot';
import * as KeyStore from '@/platform/key-store';
import type { KaiNotice } from '@/review/types';

// Kai's notice (round 2, part 7): Kai saw that the new words are too easy or too hard and has something to say.
// Read when a round card is swiped, when the tabs show and when the Decks tab opens. Build 18 (item 114): Kai says it
// in the Kai tab's chat (`src/kai-tab/notice-talk.ts`). After a round the Review tab sends the learner there, once per
// message; while one waits, the Kai tab has a line on top and (unread) a dot.
let notice: KaiNotice | null = null;
const listeners = new Set<() => void>();
const set = (next: KaiNotice | null) => {
  if (notice === next) return;
  notice = next;
  listeners.forEach((l) => l());
};

export const getKaiNotice = () => notice;
// The learner answered it (step 1) or saw the card (step 2): the line and the dot go away.
export const clearKaiNotice = () => set(null);
// A read that fails changes nothing: the notice is still on the server and comes with the next read.
export async function loadKaiNotice(): Promise<KaiNotice | null> {
  try {
    set((await api.fetchKaiNotice()) ?? null);
  } catch {
    // keep what we have
  }
  return notice;
}
export function useKaiNotice() {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), getKaiNotice, getKaiNotice);
}

// Read or not (walkthrough 2026-12-08, #12): the Kai tab's dot is only for a message the learner has not opened yet.
// A question (part 'ask') stays until it is answered, but once it was on screen it is read: its dot goes. The answer
// that follows (part 'changed') is a new message. Kept on the phone (in SECURE_KEYS), so the dot does not come back
// after a restart.
const READ_KEY = 'lockwords.kaiNoticeRead';
let readKey: string | null = null;
const keyOf = (n: Pick<KaiNotice, 'id' | 'part' | 'step'>) => `${n.id}:${n.part ?? n.step}`;
const setRead = (next: string | null) => {
  if (next === readKey) return;
  readKey = next;
  listeners.forEach((l) => l());
};
export const isKaiNoticeUnread = (n: KaiNotice | null) => n !== null && keyOf(n) !== readKey;
export function markKaiNoticeRead(n: KaiNotice) {
  setRead(keyOf(n));
  void KeyStore.setItemAsync(READ_KEY, keyOf(n)).catch(() => {});
}
export async function loadKaiNoticeRead() {
  const kept = await KeyStore.getItemAsync(READ_KEY).catch(() => null);
  if (kept) setRead(kept);
}
// Delete account and tests.
export function forgetKaiNoticeRead() {
  setRead(null);
  void KeyStore.deleteItemAsync(READ_KEY).catch(() => {});
}
const unreadNow = () => isKaiNoticeUnread(notice);
// True while Kai has a message after a round that the learner has not opened.
export const useKaiNoticeUnread = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), unreadNow, unreadNow);

// A tap option is one line: with the translation switch on it is in the learner's own language, with it off in the
// language they learn (docs/product.md 7.6).
export const noticeLabel = (o: { text: string; translation?: string }, translationOn: boolean) => (translationOn && o.translation ? o.translation : o.text);
