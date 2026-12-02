// Spaced repetition rules (docs/product.md 7.5). The server owns them; `now` is passed in.
// V2 names (2026-12-02): Got it, Hard, Too easy. The V1 names `easy` and `known` mean the same and are still taken
// from the app until its V2 screens are merged; history rows written before V2 carry them too.
export type Direction = 'got_it' | 'hard' | 'too_easy';
export type SwipeName = Direction | 'easy' | 'known';
export type CardState = { stage: number; known: boolean; hard: boolean; dueAt: Date | null };

export const direction = (name: SwipeName): Direction => (name === 'easy' ? 'got_it' : name === 'known' ? 'too_easy' : name);

const DAY_MS = 86_400_000;
const BACK_IN_DAYS = [1, 3, 7, 14, 30]; // stage 1..5
const NEW_CARD_GOT_IT_STAGE = 2; // Got it on a new card skips stage 1 ("BACK IN 3 DAYS")
const HARD_UNTIL_STAGE = 3; // a hard word stays on the lock screen until it reaches this stage

export function applySwipe(card: CardState, name: SwipeName, now: Date): CardState & { backInDays: number | null } {
  const dir = direction(name);
  // Too easy: the word leaves the deck (`known`). It keeps its stage, so a restored word goes on where it was.
  if (dir === 'too_easy') return { stage: card.stage, known: true, hard: false, dueAt: null, backInDays: null };
  const stage = dir === 'hard' ? 1 : card.stage === 0 ? NEW_CARD_GOT_IT_STAGE : Math.min(card.stage + 1, 5);
  const backInDays = BACK_IN_DAYS[stage - 1]!;
  const hard = dir === 'hard' || (card.hard && stage < HARD_UNTIL_STAGE);
  return { stage, known: false, hard, dueAt: new Date(now.getTime() + backInDays * DAY_MS), backInDays };
}

// What the learner already did today (events that were not undone), as the server needs it to judge one more swipe.
// newLimit: how many new words today may start (the learner's words a day plus "5 more"); left out = no limit known.
export type Today = { swipesToday: string[]; newStartedToday: number; usedItToday?: boolean; newLimit?: number };

// Is this card in today's round? Due cards, and new cards while today has room (V2: 5, 10 or 15 new words a day).
// Too easy on a new word never needs room: the word leaves the deck. A card moves once a day: a Hard word does not
// come back in the same round (Hamid, 2026-11-24).
export function canSwipe(card: CardState, today: Today, dayEnd: Date, name?: SwipeName): boolean {
  if (card.known) return false;
  if (today.swipesToday.length > 0) return false; // already swiped or answered today (also stops a double send)
  if (card.stage === 0) return (name !== undefined && direction(name) === 'too_easy') || today.newLimit === undefined || today.newStartedToday < today.newLimit;
  return card.dueAt !== null && card.dueAt < dayEnd;
}

// Use it is offered on every card, always (Hamid, 2026-11-25; from 2026-11-20 it started at stage 3).
// The field stays in the API so the rule can change on the server without a new app build.
export const canUseIt = () => true;
