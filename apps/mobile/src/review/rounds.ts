// Round 4, part A (docs/v2/round-4.md): the Review tab is an endless game of rounds. These are its small rules, pure.

// A round is 10 to 15 cards (a card = a word card or a quick check). The app cuts what the server gives into rounds of
// about 12, never more than 15.
// Item 128 (Hamid, 2026-12-09: "every round has at least 10 cards"; docs/product.md 7.2): `ROUND_MIN` is the app's one
// number for that (the server's is `MIN_ITEMS`). The cut never makes a round under 10 from a list of 10 or more.
export const ROUND_MAX = 15;
export const ROUND_MIN = 10;
// How many of `count` items the next round takes: as few rounds as can be, of even size. From 20 items every round is
// 10 to 15. Under 20 items it is one round: 16 to 19 cannot be cut into two rounds of 10 (it was two rounds of 8 to 10).
export function cutRound(count: number): number {
  if (count < 2 * ROUND_MIN) return count;
  return Math.ceil(count / Math.ceil(count / ROUND_MAX));
}
// Do `waiting` items make a round of their own? Ten or more do. Fewer (words made while a round was open: a spare
// word, a word from Kai) do not while the server has a next round: that round opens, and it holds them.
export function opensAlone(waiting: number, info: RoundInfo): boolean {
  return waiting >= ROUND_MIN || (waiting > 0 && info.canContinue === false);
}

// What the learner did in this round, one entry per swipe or answer (Undo takes the last one back).
// `kind`: a word card swiped while new ('new'), a word card of a word seen before ('review'), any quick check answered
// ('practice': the round card's "practice right" row counts every check of the round). `right`: a check's answer. `key` is the item's id (src/review/types.ts, `itemId`).
// `easy`: a new word swiped Too easy. It is replaced, not planted, so the round card does not count it (item 126).
export type Done = { key: string; cardId: string; kind: 'new' | 'review' | 'practice'; right?: boolean; easy?: boolean };
export type RoundCounts = { newWords: number; reviewed: number; practiceRight: number; practiceTotal: number };
// The round card's numbers: words are counted once (a Hard word that came back, a check of a new word), practice as
// right of answered.
export function countRound(log: readonly Done[]): RoundCounts {
  const fresh = new Set(log.filter((d) => d.kind === 'new' && !d.easy).map((d) => d.cardId));
  const seen = new Set(log.filter((d) => d.kind === 'review' && !fresh.has(d.cardId)).map((d) => d.cardId));
  const practice = log.filter((d) => d.kind === 'practice');
  return { newWords: fresh.size, reviewed: seen.size, practiceRight: practice.filter((d) => d.right).length, practiceTotal: practice.length };
}

// What the server said with its last round (docs/v2/contract.md 5): whether a next round has something, whether
// today's new words are used up, whether the next deck is still being made. Left out by an older server.
export type RoundInfo = { canContinue?: boolean; newWordsDone?: boolean; wordsMaking?: boolean };
// What the round card offers: swipe on to the next round ('more'), or nothing more today: the next words are being
// made ('soon') or all is done ('allDone'). Rounds still waiting on the phone always go on.
export type EndKind = 'more' | 'soon' | 'allDone';
export function endKind(info: RoundInfo, waiting: number): EndKind {
  if (waiting > 0 || info.canContinue !== false) return 'more';
  return info.wordsMaking ? 'soon' : 'allDone';
}

// A big celebration (more confetti, Kai's streak pose, a short buzz): the first round of the day, a streak of 3, 7,
// 14, 30, 60 or 100 days, and every 50 words learned. Other rounds get the normal confetti, so it does not get boring.
// A streak grows once a day, on the first round of the day: so a streak day is celebrated on that round (it then shows
// the streak big, `streakMilestone`), not on every round of the day.
export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100] as const;
const WORDS_MILESTONE = 50;
export const streakMilestone = (streakDays: number) => (STREAK_MILESTONES as readonly number[]).includes(streakDays);
export function bigCelebration(p: { firstToday: boolean; learnedNow: number; newThisRound: number }): boolean {
  if (p.firstToday) return true;
  const before = p.learnedNow - p.newThisRound;
  return p.newThisRound > 0 && Math.floor(p.learnedNow / WORDS_MILESTONE) > Math.floor(before / WORDS_MILESTONE);
}

// The streak line on the round card shows from 2 days.
export const STREAK_FROM = 2;
