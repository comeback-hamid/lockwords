// Spaced repetition rules (docs/product.md 7.5). The server owns them; `now` is passed in.
// V2 names (2026-12-02): Got it, Hard, Too easy. The V1 names `easy` and `known` mean the same and are still taken
// from the app until its V2 screens are merged; history rows written before V2 carry them too.
//
// SRS and plant growth (item 107, Hamid 2026-12-09):
// - A word the learner has not met is unseen: no planted day (`plantedAt` null). It is not a plant.
// - The first Got it or Hard plants it: a seed (stage 0), back tomorrow. No jump.
// - A planted word grows one stage when it is remembered (the callers let it move only when it is due, once a day).
// - Hard or a wrong answer: the same stage, back tomorrow. Two misses in a row, on different review days, take it down
//   one stage, never below seed.
export type Direction = 'got_it' | 'hard' | 'too_easy';
export type SwipeName = Direction | 'easy' | 'known';
// plantedAt: the first sight; null or left out = unseen (see isPlanted). misses: Hard swipes and wrong answers in a row.
export type CardState = { stage: number; known: boolean; hard: boolean; dueAt: Date | null; plantedAt?: Date | null; misses?: number; lastMissAt?: Date | null };
export type FullState = Required<CardState>;

export const direction = (name: SwipeName): Direction => (name === 'easy' ? 'got_it' : name === 'known' ? 'too_easy' : name);

const DAY_MS = 86_400_000;
const TOP_STAGE = 5;
// Days a word waits after it reached a stage: seed, sprout, young plant, bud, flower, full bloom (mastered: it comes back rarely).
export const WAIT_DAYS = [1, 3, 7, 30, 30, 90];
const HARD_BACK_DAYS = 1; // Hard or a wrong answer: back tomorrow
const MISSES_TO_DROP = 2; // every second miss in a row takes the word down one stage

// The one rule for "is this word a plant". A card with a stage and no planted day was moved by a server from before
// this change (while the new one was starting): it is a plant too. History rows from before have no `plantedAt`: for
// them "was new" is stage 0, which is this same rule.
export const isPlanted = (card: { stage: number; plantedAt?: Date | string | null }) => card.plantedAt != null || card.stage > 0;

// Every field of the state, and nothing else of the card. What a history row and a save need.
export const stateOf = (c: CardState): FullState => ({ stage: c.stage, known: c.known, hard: c.hard, dueAt: c.dueAt, plantedAt: c.plantedAt ?? null, misses: c.misses ?? 0, lastMissAt: c.lastMissAt ?? null });

// missedToday: the word's last miss was on this same review day (day.ts onReviewDay). It does not count again.
export function applySwipe(card: CardState, name: SwipeName, now: Date, opts: { missedToday?: boolean } = {}): FullState & { backInDays: number | null } {
  const dir = direction(name);
  const was = stateOf(card);
  // Too easy: the word leaves the deck (`known`). It is never planted by it, and a planted word keeps its stage, so a
  // restored word goes on where it was.
  if (dir === 'too_easy') return { ...was, known: true, hard: false, dueAt: null, backInDays: null };
  const back = (days: number) => ({ dueAt: new Date(now.getTime() + days * DAY_MS), backInDays: days });
  const plantedAt = was.plantedAt ?? now;
  if (dir === 'hard') {
    const counts = !opts.missedToday;
    const misses = was.misses + (counts ? 1 : 0);
    const drop = isPlanted(card) && counts && misses % MISSES_TO_DROP === 0;
    return { ...was, stage: Math.max(0, was.stage - (drop ? 1 : 0)), known: false, hard: true, plantedAt, misses, lastMissAt: now, ...back(HARD_BACK_DAYS) };
  }
  // First sight: a seed.
  if (!isPlanted(card)) return { ...was, stage: 0, known: false, hard: false, plantedAt, misses: 0, ...back(WAIT_DAYS[0]!) };
  const stage = Math.min(was.stage + 1, TOP_STAGE);
  // The lock screen: a hard word stops being hard when it is remembered twice in a row. The first Got it after a miss
  // only sets the misses back to 0.
  return { ...was, stage, known: false, hard: was.hard && was.misses > 0, plantedAt, misses: 0, ...back(WAIT_DAYS[stage]!) };
}

// What the learner already did today (events that were not undone), as the server needs it to judge one more swipe.
// newLimit: how many new words today may start (the learner's words a day plus "5 more"); left out = no limit known.
export type Today = { swipesToday: string[]; newStartedToday: number; usedItToday?: boolean; newLimit?: number };

// Is this card in today's round? Due cards, and unseen words while today has room (V2: 5, 10, 15 or 20 new words a
// day). A planted seed that is due is a review card: it needs no room. Too easy on an unseen word never needs room:
// the word leaves the deck. A card moves once a day: a Hard word does not come back in the same round (Hamid, 2026-11-24).
export function canSwipe(card: CardState, today: Today, dayEnd: Date, name?: SwipeName): boolean {
  if (card.known) return false;
  if (today.swipesToday.length > 0) return false; // already swiped or answered today (also stops a double send)
  if (!isPlanted(card)) return (name !== undefined && direction(name) === 'too_easy') || today.newLimit === undefined || today.newStartedToday < today.newLimit;
  return card.dueAt !== null && card.dueAt < dayEnd;
}

// Use it is offered on every card, always (Hamid, 2026-11-25; from 2026-11-20 it started at stage 3).
// The field stays in the API so the rule can change on the server without a new app build.
export const canUseIt = () => true;
