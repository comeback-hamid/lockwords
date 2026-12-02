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
export type TodayEvent = { cardId: string; kind: EventKind; at: Date; stage: number }; // stage = after the event
// `easy` and `known` are the V1 names of gotIt and tooEasy: the same numbers, until the app's V2 screens are merged.
export type TodayNumbers = { words: number; minutes: number; gotIt: number; hard: number; tooEasy: number; easy: number; known: number; stages: number[] };

const GOT_IT: EventKind[] = ['got_it', 'easy', 'use_it', 'check_right']; // a good sentence and a right answer count like Got it
const HARD: EventKind[] = ['hard', 'check_wrong']; // a wrong answer is the same as Hard
const TOO_EASY: EventKind[] = ['too_easy', 'known'];

// `events` are today's swipes and answers that were not undone, oldest first.
export function todayNumbers(events: TodayEvent[]): TodayNumbers {
  const last = new Map<string, TodayEvent>(); // insertion order = the order the words were first seen
  for (const e of events) last.set(e.cardId, e);
  const finals = [...last.values()];
  let ms = 0;
  for (let i = 1; i < events.length; i++) ms += Math.min(events[i]!.at.getTime() - events[i - 1]!.at.getTime(), MAX_GAP_MS);
  const count = (kinds: EventKind[]) => finals.filter((e) => kinds.includes(e.kind)).length;
  const gotIt = count(GOT_IT), tooEasy = count(TOO_EASY);
  return { words: finals.length, minutes: events.length ? Math.max(1, Math.ceil(ms / 60_000)) : 0, gotIt, hard: count(HARD), tooEasy, easy: gotIt, known: tooEasy, stages: finals.map((e) => e.stage) };
}
