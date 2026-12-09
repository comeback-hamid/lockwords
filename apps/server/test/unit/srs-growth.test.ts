import { expect, test } from 'vitest';

import { isFinished, type PlanRow } from '../../src/plan/order.js';
import { memoryOf } from '../../src/profile/memory.js';
import { bankNumbers } from '../../src/progress/numbers.js';
import { onReviewDay } from '../../src/review/day.js';
import { pickSpare } from '../../src/review/harder.js';
import { withChecks, type Check } from '../../src/review/round.js';
import { applySwipe, canSwipe, isPlanted, stateOf, type CardState } from '../../src/review/srs.js';
import { todayNumbers } from '../../src/review/summary.js';

// SRS and plant growth (item 107, Hamid's yes of 2026-12-09; docs/product.md 7.5).
const now = new Date('2026-12-09T10:00:00Z');
const dayEnd = new Date('2026-12-10T04:00:00Z');
const days = (n: number) => new Date(now.getTime() + n * 86_400_000);
const unseen: CardState = { stage: 0, known: false, hard: false, dueAt: null, plantedAt: null, misses: 0, lastMissAt: null };
const plant = (stage: number, over: Partial<CardState> = {}): CardState => ({ ...unseen, stage, plantedAt: days(-10), dueAt: days(-1), ...over });
const none = { swipesToday: [] as string[], newStartedToday: 0 };

test('an unseen word is not a plant; a planted seed is', () => {
  expect(isPlanted(unseen)).toBe(false);
  expect(isPlanted(plant(0))).toBe(true);
  expect(isPlanted({ stage: 2 })).toBe(true); // a card moved by a server from before this change: a stage, no planted day
});

test('first sight plants the word: a seed, back tomorrow, no jump (Got it or Hard)', () => {
  expect(applySwipe(unseen, 'got_it', now)).toEqual({ stage: 0, known: false, hard: false, dueAt: days(1), plantedAt: now, misses: 0, lastMissAt: null, backInDays: 1 });
  expect(applySwipe(unseen, 'easy', now)).toMatchObject({ stage: 0, plantedAt: now, backInDays: 1 }); // the V1 name
  // Hard on first sight: planted too, on the lock screen, and it is the first miss.
  expect(applySwipe(unseen, 'hard', now)).toEqual({ stage: 0, known: false, hard: true, dueAt: days(1), plantedAt: now, misses: 1, lastMissAt: now, backInDays: 1 });
});

test('a planted word grows one stage when it is remembered; the wait after each stage is 1, 3, 7, 30, 30, 90 days', () => {
  expect([0, 1, 2, 3, 4, 5].map((stage) => applySwipe(plant(stage), 'got_it', now)).map((c) => [c.stage, c.backInDays])).toEqual([[1, 3], [2, 7], [3, 30], [4, 30], [5, 90], [5, 90]]);
  const grown = applySwipe(plant(1), 'got_it', now);
  expect(grown.dueAt).toEqual(days(7));
  expect(grown.plantedAt).toEqual(days(-10)); // the planted day never moves
});

test('Hard or a wrong answer: the word stays at its stage and comes back tomorrow', () => {
  expect(applySwipe(plant(3), 'hard', now)).toEqual({ stage: 3, known: false, hard: true, dueAt: days(1), plantedAt: days(-10), misses: 1, lastMissAt: now, backInDays: 1 });
});

test('two misses in a row take the word down one stage, never below seed; every second miss in a row drops one', () => {
  const once = plant(3, { misses: 1, lastMissAt: days(-1), hard: true });
  expect(applySwipe(once, 'hard', now)).toMatchObject({ stage: 2, misses: 2, hard: true, backInDays: 1, dueAt: days(1) });
  expect(applySwipe(plant(2, { misses: 2, lastMissAt: days(-1) }), 'hard', now)).toMatchObject({ stage: 2, misses: 3 });
  expect(applySwipe(plant(2, { misses: 3, lastMissAt: days(-1) }), 'hard', now)).toMatchObject({ stage: 1, misses: 4 });
  expect(applySwipe(plant(0, { misses: 1, lastMissAt: days(-1) }), 'hard', now)).toMatchObject({ stage: 0, misses: 2 }); // a seed stays a seed
});

test('a second miss on the same review day does not count again', () => {
  const once = plant(3, { misses: 1, lastMissAt: now, hard: true });
  expect(applySwipe(once, 'hard', now, { missedToday: true })).toMatchObject({ stage: 3, misses: 1, hard: true, backInDays: 1 });
});

test('onReviewDay: was that moment on this review day (a day starts at 04:00 on the learner clock)', () => {
  expect(onReviewDay(new Date('2026-12-09T05:00:00Z'), '2026-12-09', 'UTC')).toBe(true);
  expect(onReviewDay(new Date('2026-12-09T03:00:00Z'), '2026-12-09', 'UTC')).toBe(false); // still the day before
  expect(onReviewDay(null, '2026-12-09', 'UTC')).toBe(false);
});

test('a Got it sets the misses back to 0; the next miss is a first miss again', () => {
  const back = applySwipe(plant(2, { misses: 1, lastMissAt: days(-1), hard: true }), 'got_it', now);
  expect(back).toMatchObject({ stage: 3, misses: 0 });
  expect(applySwipe({ ...stateOf(back), dueAt: days(-1) }, 'hard', days(30))).toMatchObject({ stage: 3, misses: 1 });
});

test('the lock screen: a hard word stops being hard when it is remembered twice in a row', () => {
  const missed = plant(1, { misses: 1, lastMissAt: days(-1), hard: true });
  const first = applySwipe(missed, 'got_it', now);
  expect(first).toMatchObject({ hard: true, misses: 0 }); // the first Got it after a miss only sets the misses to 0
  expect(applySwipe(stateOf(first), 'got_it', days(7))).toMatchObject({ hard: false, misses: 0 });
});

test('Too easy: the word leaves its deck and is never planted by it', () => {
  expect(applySwipe(unseen, 'too_easy', now)).toEqual({ stage: 0, known: true, hard: false, dueAt: null, plantedAt: null, misses: 0, lastMissAt: null, backInDays: null });
  expect(applySwipe(plant(2, { hard: true }), 'known', now)).toMatchObject({ stage: 2, known: true, hard: false, dueAt: null, plantedAt: days(-10) });
});

test('a planted seed that is due is a review card: it needs no room in today\'s new words; an unseen word does', () => {
  const full = { ...none, newStartedToday: 10, newLimit: 10 };
  expect(canSwipe(unseen, full, dayEnd)).toBe(false);
  expect(canSwipe(unseen, full, dayEnd, 'too_easy')).toBe(true);
  expect(canSwipe(plant(0), full, dayEnd)).toBe(true); // due
  expect(canSwipe(plant(0, { dueAt: days(3) }), none, dayEnd)).toBe(false); // planted today: not due before tomorrow
});

test('a planted seed may come as a quick check, like any started word; an unseen word never', () => {
  const check = (cardId: string): Check => ({ id: `k-${cardId}`, cardId, type: 'meaning', prompt: cardId, options: ['a', 'b', 'c'], answer: 0, optionsIn: 'native' });
  const card = (id: string, plantedAt: Date | null) => ({ id, stage: 0, plantedAt, lastKind: plantedAt ? 'got_it' : null });
  const cards = [card('a', days(-1)), card('b', days(-1)), card('c', days(-1)), card('d', null), card('e', null), card('f', null)];
  const items = withChecks(cards, new Map(cards.map((c) => [c.id, [check(c.id)]])), new Set());
  expect(items.map((i) => i.kind)).toEqual(['card', 'card', 'check', 'card', 'card', 'card']);
});

test('a deck is finished when every word is planted (or Too easy), also while they are all seeds', () => {
  const deck = (cards: PlanRow['cards']): PlanRow => ({ id: 'd', title: 'D', titleTranslation: null, kind: 'plan', state: 'ready', position: 0, createdAt: now, pictureId: null, cards });
  expect(isFinished(deck([{ stage: 0, known: false, reviewed: true, planted: true }, { stage: 0, known: true, reviewed: true, planted: false }]))).toBe(true);
  expect(isFinished(deck([{ stage: 0, known: false, reviewed: true, planted: true }, { stage: 0, known: false, reviewed: false, planted: false }]))).toBe(false);
});

test('today: planted = words first met today, watered = planted words reviewed today, grew = words whose stage went up', () => {
  const at = (s: number) => new Date(Date.UTC(2026, 11, 9, 10, 0, s));
  const n = todayNumbers([
    { cardId: 'a', kind: 'got_it', at: at(0), stage: 0, from: 0, fresh: true }, // first sight: planted, a seed, not grown
    { cardId: 'b', kind: 'got_it', at: at(10), stage: 1, from: 0, fresh: false }, // a seed remembered: watered and grown
    { cardId: 'c', kind: 'hard', at: at(20), stage: 2, from: 2, fresh: false }, // watered, not grown
    { cardId: 'd', kind: 'too_easy', at: at(30), stage: 0, from: 0, fresh: true }, // left its deck: not planted
    { cardId: 'e', kind: 'check_right', at: at(40), stage: 3, from: 2, fresh: false },
    { cardId: 'e', kind: 'check_wrong', at: at(50), stage: 3, from: 3, fresh: false }, // a later miss the same day: it still grew today
    { cardId: 'f', kind: 'got_it', at: at(60), stage: 2, fresh: false }, // a store that does not know the stage before: not counted
  ]);
  expect(n).toMatchObject({ planted: 1, watered: 4, grew: 2 });
  expect(todayNumbers([])).toMatchObject({ planted: 0, watered: 0, grew: 0 });
});

test('Your memory: byStage stays for older apps; unseen and planted say what is a plant', () => {
  const w = (stage: number, planted: boolean) => ({ stage, planted });
  const m = memoryOf([w(0, false), w(0, false), w(0, true), w(1, true), w(5, true)]);
  expect(m).toEqual({ byStage: [3, 1, 0, 0, 0, 1], new: 3, learning: 1, mastered: 1, gapsInDays: [3, 7, 30, 30, 90], unseen: 2, planted: [1, 1, 0, 0, 0, 1], waitsInDays: [1, 3, 7, 30, 30, 90] });
});

test('the V1 word numbers: new = unseen, a planted seed is learning', () => {
  const n = bankNumbers([{ stage: 0, known: false, hard: false, planted: false }, { stage: 0, known: false, hard: false, planted: true }, { stage: 2, known: false, hard: false }]);
  expect(n).toMatchObject({ new: 1, learning: 2, started: 2 });
});

// Too easy (point 6): the word that takes the place is harder than the word that left.
test('pickSpare: the first spare that is harder than the removed word (rarer in English); never an easier one while a harder one is left', () => {
  const spares = ['door', 'water', 'window', 'ubiquitous'].map((text) => ({ text, kind: 'word' }));
  expect(spares[pickSpare('table', spares, true)]!.text).toBe('window'); // "door" and "water" are more common than "table"
  expect(spares[pickSpare('window', spares, true)]!.text).toBe('ubiquitous'); // not among the common words at all
});

test('pickSpare: no harder spare left = the hardest one left; no spare = none', () => {
  const spares = ['door', 'table', 'water'].map((text) => ({ text, kind: 'word' }));
  expect(spares[pickSpare('ubiquitous', spares, true)]!.text).toBe('table'); // the rarest of the three
  expect(pickSpare('table', [], true)).toBe(-1);
});

test('pickSpare: a language with no frequency list keeps the deck order (the spares are written harder than the deck)', () => {
  const spares = ['agua', 'ventana'].map((text) => ({ text, kind: 'word' }));
  expect(pickSpare('mesa', spares, false)).toBe(0);
});
