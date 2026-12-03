import { useSyncExternalStore } from 'react';

import { api } from '@/auth/boot';
import type { KaiNotice } from '@/review/types';

// Kai's notice (round 2, part 7): Kai saw that the new words are too easy or too hard and has something to say.
// Read when "All cards done" shows and when the Decks tab opens. While there is one, "All cards done" has a line with
// Kai and the round Kai button on the Decks tab has a dot. A tap on either opens the chat with it (/review/kai-notice).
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

// A tap option is one line: with the translation switch on it is in the learner's own language, with it off in the
// language they learn (docs/product.md 7.6).
export const noticeLabel = (o: { text: string; translation?: string }, translationOn: boolean) => (translationOn && o.translation ? o.translation : o.text);
