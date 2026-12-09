// The daily "Do you remember this word?" notification (feedback item 121, docs/product.md 7.4): the phone's rules.
// The server picks the word of each day (`GET /v1/notifications/words`); the phone decides when it shows and when we
// ask for the permission. Pure: the time is passed in. All days are on the phone's own clock.
import type { components } from '@/api/schema';

export type DayWord = components['schemas']['NotificationWord'];
export type Planned = { cardId: string; word: string; at: Date };

export const HOUR = 19; // 19:00: the evening, after work or school, before bed
export const QUIET = { from: 22, to: 8 }; // never between 22:00 and 08:00
export const MAX = 7; // iOS keeps 64 waiting notifications at most; we use 7

const two = (n: number) => String(n).padStart(2, '0');
export const localDay = (now: Date) => `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;

// What to schedule: the server's words, each at 19:00 of its day. One a day at most. A time that has passed is left
// out, and so is today when the learner already finished a round today (`doneDay`): we never nag someone who practiced.
export function planFor(words: readonly DayWord[], now: Date, doneDay: string | null): Planned[] {
  const days = new Set<string>();
  const out: Planned[] = [];
  for (const w of words) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w.day);
    if (!match || days.has(w.day) || w.day === doneDay) continue;
    const at = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), HOUR, 0, 0, 0);
    if (at.getTime() <= now.getTime()) continue;
    days.add(w.day);
    out.push({ cardId: w.cardId, word: w.word, at });
    if (out.length === MAX) break;
  }
  return out;
}

// What the phone keeps. firstDay: the day of the first finished round (the install day: onboarding ends with a round).
// rounds: finished rounds, ever. asked: our own question was answered. on: the learner wants the reminder.
// doneDay: the day of the newest finished round.
export type Kept = { firstDay: string | null; rounds: number; asked: boolean; on: boolean; doneDay: string | null };
export const START: Kept = { firstDay: null, rounds: 0, asked: false, on: false, doneDay: null };

export const roundEnded = (kept: Kept, today: string): Kept => ({ ...kept, firstDay: kept.firstDay ?? today, rounds: kept.rounds + 1, doneDay: today });

// When we ask "Can I remind you?": right after a finished round, never on first open and never after the very first
// round. It is the 2nd finished round, or a round finished on a later day than the first one. Once: an answer (yes or
// not now) ends it, and Profile has the switch from then on.
export const mayAsk = (kept: Kept, today: string): boolean =>
  !kept.asked && !kept.on && kept.doneDay === today && kept.firstDay !== null && (kept.rounds >= 2 || today > kept.firstDay);
