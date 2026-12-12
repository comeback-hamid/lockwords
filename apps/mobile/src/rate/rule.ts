import type { Done } from '@/review/rounds';
import { reviewDayOf } from '@/review/round-keeper';
import type { RoundItem } from '@/review/types';

// "Rate the app" (item 120, Hamid 2026-12-09; docs/product.md 7.2): when the app may ask for a rating with the phone's
// own prompt. Pure rules: what the phone keeps, and the two questions "did this round go well?" and "may we ask now?".
// We never show our own "Do you like the app?" question first: Apple's rules want the phone's prompt alone.

// What the phone keeps (src/rate/state.ts).
// `firstDay`: the review day this was first kept (the install day). `days`: on how many different review days a round
// was finished in the Review tab; `lastDay` is the last of them. `asked`: when we asked in the last 365 days (ms).
// `version`: the app version we last asked in.
export type RateState = { firstDay: string; days: number; lastDay: string | null; asked: number[]; version: string | null };

export const MIN_REVIEW_DAYS = 3; // rounds finished on this many different review days
export const ASK_GAP_DAYS = 60; // our own gap between two asks
export const ASKS_PER_YEAR = 3; // as Apple: at most 3 prompts in 365 days
export const GOOD_SHARE = 0.6; // of a round: words that did not come back as Hard, and right practice answers
export const MIN_ROUND = 5; // a round with fewer words and answers says too little
const DAY_MS = 86_400_000;
const YEAR_MS = 365 * DAY_MS;

export const newState = (now: Date): RateState => ({ firstDay: reviewDayOf(now), days: 0, lastDay: null, asked: [], version: null });

// A goal was reached (b20: `ask.ts` calls it on the end cards; it was a finished round): its review day counts once
// (the review day changes at 04:00). So "3 review days" are 3 days with a reached goal.
export function roundDone(state: RateState, now: Date): RateState {
  const day = reviewDayOf(now);
  return state.lastDay === day ? state : { ...state, days: state.days + 1, lastDay: day };
}

// We asked now, in this app version. Asks older than a year are dropped.
export function asked(state: RateState, now: Date, version: string): RateState {
  const t = now.getTime();
  return { ...state, asked: [...state.asked.filter((a) => t - a < YEAR_MS), t], version };
}

// May we ask now? Yes when all of these hold:
// - rounds were finished on at least 3 different review days (so never in the first session),
// - today is not the install day,
// - we did not ask in this app version yet,
// - we did not ask in the last 60 days, and fewer than 3 times in the last 365 days.
// The phone has its own limits on top (Apple: 3 prompts in 365 days; Google: its own quota) and may show nothing.
export function mayAsk(state: RateState, now: Date, version: string): boolean {
  const t = now.getTime();
  if (state.days < MIN_REVIEW_DAYS) return false;
  if (state.firstDay === reviewDayOf(now)) return false;
  if (state.version !== null && state.version === version) return false;
  if (state.asked.some((a) => t - a < ASK_GAP_DAYS * DAY_MS)) return false;
  return state.asked.filter((a) => t - a < YEAR_MS).length < ASKS_PER_YEAR;
}

// Did this round go well? At least 60 % good, of at least 5: a word is good when it did not come back in the round
// (the first Hard on a word puts a copy of its card at the end: round-store.ts, `cameBack`), a practice answer when it
// was right. And no swipe or answer of it failed to save ("Could not save").
export function wentWell(round: { items: readonly RoundItem[]; log: readonly Done[] }, failedSaves: number): boolean {
  if (failedSaves > 0) return false;
  const seen = new Set<string>();
  const hard = new Set<string>();
  for (const it of round.items) {
    if (it.kind !== 'card' || it.card.lookOnly) continue; // a look card (the word tapped on the widget) is not a swipe
    if (seen.has(it.card.id)) hard.add(it.card.id);
    seen.add(it.card.id);
  }
  const words = new Set(round.log.filter((d) => d.kind !== 'practice').map((d) => d.cardId));
  const practice = round.log.filter((d) => d.kind === 'practice');
  const total = words.size + practice.length;
  const good = [...words].filter((id) => !hard.has(id)).length + practice.filter((d) => d.right).length;
  return total >= MIN_ROUND && good >= total * GOOD_SHARE - 1e-9;
}
