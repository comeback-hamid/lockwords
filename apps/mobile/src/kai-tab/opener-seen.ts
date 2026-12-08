import { useSyncExternalStore } from 'react';

import * as KeyStore from '@/platform/key-store';
import { reviewDayOf } from '@/review/round-keeper';

// The review day on which the learner last opened the Kai tab (UX review 2026-12-07, #5). The server's dot says "today's
// opener waits" until the opener is answered; opening the tab is enough for the tab bar's dot to go away for the rest
// of that review day. A message after a round (the notice) keeps its own dot. Kept on the phone (in SECURE_KEYS).
const KEY = 'lockwords.kaiOpenerSeen';
let seenDay: string | null = null;
const listeners = new Set<() => void>();
const set = (day: string | null) => {
  if (day === seenDay) return;
  seenDay = day;
  listeners.forEach((l) => l());
};

export const openerSeenToday = (now = new Date()) => seenDay === reviewDayOf(now);

export function markOpenerSeen(now = new Date()) {
  const day = reviewDayOf(now);
  set(day);
  void KeyStore.setItemAsync(KEY, day).catch(() => {});
}

export async function loadOpenerSeen() {
  set(await KeyStore.getItemAsync(KEY).catch(() => null));
}

// Delete account and tests.
export function forgetOpenerSeen() {
  set(null);
  void KeyStore.deleteItemAsync(KEY).catch(() => {});
}

const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
const snapshot = () => seenDay;
// The kept day, so the tab bar draws again when it changes.
export const useOpenerSeenDay = () => useSyncExternalStore(subscribe, snapshot, snapshot);
