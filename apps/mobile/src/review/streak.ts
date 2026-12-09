import * as SecureStore from '@/platform/key-store';

import { api } from '@/auth/boot';
import { STREAK_FROM } from '@/review/rounds';

// Round 4 (docs/v2/round-4.md, part A2): the streak lives on the round card (the mid-round streak card A7 is gone).
// The key holds the review day of the last round card, so the first round card of a day is known (a big celebration).
const KEY = 'lockwords.streakShown'; // listed in SECURE_KEYS, so a fresh install clears it

// For the round card that shows now: the streak line (from 2 days, else null) and whether this is the first round card
// of the review day. Asking marks today. null = the server could not be reached (no line, no big celebration).
// The same answer from a summary that was read ahead (build 18, item 129: the round card must not wait). `peek` only
// reads; `markStreakShown` marks today when the card really shows.
export async function streakPeek(summary: { day: string; streakDays: number }): Promise<{ days: number | null; firstToday: boolean; day: string }> {
  const firstToday = (await SecureStore.getItemAsync(KEY)) !== summary.day;
  return { days: summary.streakDays >= STREAK_FROM ? summary.streakDays : null, firstToday, day: summary.day };
}
export const markStreakShown = (day: string) => SecureStore.setItemAsync(KEY, day).catch(() => {});

export async function streakToShow(): Promise<{ days: number | null; firstToday: boolean } | null> {
  try {
    const { day, streakDays } = await api.fetchSummary();
    const firstToday = (await SecureStore.getItemAsync(KEY)) !== day;
    if (firstToday) await SecureStore.setItemAsync(KEY, day);
    return { days: streakDays >= STREAK_FROM ? streakDays : null, firstToday };
  } catch {
    return null;
  }
}
