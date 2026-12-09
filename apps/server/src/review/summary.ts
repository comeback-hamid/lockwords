// The numbers the Review screens show: the streak and what was done today. Pure: everything is passed in.
// A day here is a review day ("YYYY-MM-DD", see day.ts).

const DAY_MS = 86_400_000;
const MAX_GAP_MS = 60_000; // a longer pause between two swipes is a break, not review time

const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);

// Review days in a row with at least one swipe, ending today, or yesterday when today has none yet.
export function streakDays(daysWithReviews: string[], today: string): number {
  const days = new Set(daysWithReviews);
  let day = days.has(today) ? today : dayBefore(today);
  let streak = 0;
  while (days.has(day)) {
    streak++;
    day = dayBefore(day);
  }
  return streak;
}

// The kinds of a history row. V2: got_it, hard, too_easy, a good sentence (use_it) and quick-check answers.
// `easy` and `known` are the V1 names of got_it and too_easy, in rows written before V2.
export type EventKind = 'got_it' | 'hard' | 'too_easy' | 'use_it' | 'check_right' | 'check_wrong' | 'easy' | 'known';
// stage = after the event. `fresh`: the word was unseen (not planted) before the event. `from`: the stage before the
// event. Both are left out by a store that does not know.
export type TodayEvent = { cardId: string; kind: EventKind; at: Date; stage: number; fresh?: boolean; from?: number };
// `easy` and `known` are the V1 names of gotIt and tooEasy: the same numbers, until the app's V2 screens are merged.
export type TodayNumbers = { words: number; minutes: number; gotIt: number; hard: number; tooEasy: number; easy: number; known: number; stages: number[]; planted: number; watered: number; grew: number };

const GOT_IT: EventKind[] = ['got_it', 'easy', 'use_it', 'check_right']; // a good sentence and a right answer count like Got it
const HARD: EventKind[] = ['hard', 'check_wrong']; // a wrong answer is the same as Hard
const TOO_EASY: EventKind[] = ['too_easy', 'known'];

// `events` are today's swipes and answers that were not undone, oldest first. `early` (item 107 follow-up): the words
// of today's early reviews that were remembered (an extra round; no history row, the word was not due). Each counts
// as watered, once, unless the word has a row today (then it is counted already).
export function todayNumbers(events: TodayEvent[], early: string[] = []): TodayNumbers {
  const last = new Map<string, TodayEvent>(); // insertion order = the order the words were first seen
  for (const e of events) last.set(e.cardId, e);
  const finals = [...last.values()];
  let ms = 0;
  for (let i = 1; i < events.length; i++) ms += Math.min(events[i]!.at.getTime() - events[i - 1]!.at.getTime(), MAX_GAP_MS);
  const count = (kinds: EventKind[]) => finals.filter((e) => kinds.includes(e.kind)).length;
  const gotIt = count(GOT_IT), tooEasy = count(TOO_EASY);
  // Build 12, item 96: the day-end screen shows the words planted (words first met today) and watered (planted words
  // reviewed today). A word is one or the other, by its first event of the day. A new word that was "too easy" is
  // replaced, so it was not planted. Item 107: `grew` = words that reached a higher stage today than they had before
  // their first event of the day (watering is not growing; a first sight makes a seed, which is not growth).
  const first = new Map<string, TodayEvent>();
  for (const e of events) if (!first.has(e.cardId)) first.set(e.cardId, e);
  const planted = finals.filter((e) => first.get(e.cardId)!.fresh && !TOO_EASY.includes(e.kind)).length;
  const watered = finals.filter((e) => !first.get(e.cardId)!.fresh).length + new Set(early.filter((id) => !last.has(id))).size;
  const top = new Map<string, number>(); // the highest stage a word reached today
  for (const e of events) top.set(e.cardId, Math.max(top.get(e.cardId) ?? 0, e.stage));
  const grew = finals.filter((e) => first.get(e.cardId)!.from !== undefined && top.get(e.cardId)! > first.get(e.cardId)!.from!).length;
  return { words: finals.length, minutes: events.length ? Math.max(1, Math.ceil(ms / 60_000)) : 0, gotIt, hard: count(HARD), tooEasy, easy: gotIt, known: tooEasy, stages: finals.map((e) => e.stage), planted, watered, grew };
}
