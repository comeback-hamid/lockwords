import type { Done } from '@/review/rounds';
import { reviewDayOf } from '@/review/round-keeper';
import type { RoundItem } from '@/review/types';

// "Rate the app" (item 120, Hamid 2026-12-09; docs/product.md 7.2): when the app may ask for a rating with the phone's
// own prompt. Pure rules: what the phone keeps, and the two questions "did this round go well?" and "may we ask now?".
// We never show our own "Do you like the app?" question first: Apple's rules want the phone's prompt alone.

// What the phone keeps (src/rate/state.ts).
// `firstDay`: the review day this was first kept (the install day). `days`: on how many different review days a round
// was finished in the Review tab; `lastDay` is the last of them. `asked`: when we asked in the last 365 days (ms).
// `version`: the app version we last asked in (the day-one asks keep none). `first`: the review day of the ask after the
// Day 1 card (Hamid, 2026-12-14); missing on a phone that never had it (a learner from before, who keeps the old rules).
export type RateState = { firstDay: string; days: number; lastDay: string | null; asked: number[]; version: string | null; first?: string | null };

export const DAY_ONE_ASKS = 2; // the ask after the Day 1 card, and one more after the next goal of that review day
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

// Why we ask now, or null (Hamid, 2026-12-14: "show rate and review right after the first review of users, before the
// paywall. If they didn't rate, ask them more on day one."). We cannot know whether they rated, so:
// - first_round: the learner went on from the Day 1 card (the very first goal). Once per phone. Not "3 review days",
//   not "not on the install day", and the round need not have gone well.
// - day_one_again: the next reached goal on that same review day: once more (2 asks on day one at most).
// - regular: after that (and for a learner from before this rule) the old rules: a good session, `mayAsk`.
export type AskReason = 'first_round' | 'day_one_again' | 'regular';
export function askReason(state: RateState, now: Date, version: string, round: { dayOne: boolean; well: boolean }): AskReason | null {
  const today = reviewDayOf(now);
  if (round.dayOne) return state.first ? null : 'first_round';
  if (state.first && state.first === today) {
    const onDayOne = state.asked.filter((a) => reviewDayOf(new Date(a)) === today).length;
    return onDayOne < DAY_ONE_ASKS ? 'day_one_again' : null;
  }
  return round.well && mayAsk(state, now, version) ? 'regular' : null;
}

// We asked for this reason. The day-one asks keep the day and no app version, so they never use up the version rule.
export function askedFor(state: RateState, now: Date, version: string, reason: AskReason): RateState {
  if (reason === 'regular') return asked(state, now, version);
  const next = asked(state, now, version);
  return { ...next, version: state.version, first: state.first ?? reviewDayOf(now) };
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
