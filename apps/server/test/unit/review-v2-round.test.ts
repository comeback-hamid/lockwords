import { expect, test } from 'vitest';

import { checkType, firstRound, pickNew, withChecks, type Check } from '../../src/review/round.js';
import { applySwipe, canSwipe, direction } from '../../src/review/srs.js';
import { todayNumbers } from '../../src/review/summary.js';

// V2 review rules (docs/product.md 7.2 "V2 changes", 7.5): the pure parts.
const now = new Date('2026-12-02T10:00:00Z');
const dayEnd = new Date('2026-12-03T04:00:00Z');
const card = (id: string, over: Partial<{ stage: number; lastKind: string | null }> = {}) => ({ id, stage: 2, lastKind: 'got_it' as string | null, ...over });
const check = (cardId: string, type: 'gap' | 'meaning'): Check => ({ id: `${cardId}-${type}`, cardId, type, prompt: 'p', options: ['a', 'b'], answer: 0, optionsIn: 'native' });
const both = (ids: string[]) => new Map(ids.map((id) => [id, [check(id, 'gap'), check(id, 'meaning')]]));
const shape = (items: { kind: string; card: { id: string }; check?: Check }[]) => items.map((i) => (i.kind === 'check' ? `?${i.card.id}:${i.check!.type}` : i.card.id));

test('swipe names: got_it, hard, too_easy; the V1 names easy and known mean the same', () => {
  expect([direction('got_it'), direction('easy'), direction('hard'), direction('too_easy'), direction('known')]).toEqual(['got_it', 'got_it', 'hard', 'too_easy', 'too_easy']);
  const fresh = { stage: 0, known: false, hard: false, dueAt: null };
  expect(applySwipe(fresh, 'got_it', now)).toMatchObject({ stage: 2, backInDays: 3 }); // a brand-new card goes to stage 2
  expect(applySwipe({ ...fresh, stage: 3 }, 'got_it', now)).toMatchObject({ stage: 4, backInDays: 14 });
  expect(applySwipe({ ...fresh, stage: 4 }, 'hard', now)).toMatchObject({ stage: 1, hard: true, backInDays: 1 });
  expect(applySwipe({ ...fresh, stage: 3, hard: true }, 'too_easy', now)).toEqual({ stage: 3, known: true, hard: false, dueAt: null, backInDays: null });
});

test('a new word can be swiped only while today has room; Too easy never uses the room', () => {
  const fresh = { stage: 0, known: false, hard: false, dueAt: null };
  const today = (newStartedToday: number) => ({ swipesToday: [], newStartedToday, newLimit: 10 });
  expect(canSwipe(fresh, today(9), dayEnd, 'got_it')).toBe(true);
  expect(canSwipe(fresh, today(10), dayEnd, 'got_it')).toBe(false);
  expect(canSwipe(fresh, today(10), dayEnd, 'hard')).toBe(false);
  expect(canSwipe(fresh, today(10), dayEnd, 'too_easy')).toBe(true);
  expect(canSwipe({ ...fresh, stage: 2, dueAt: now }, today(10), dayEnd, 'got_it')).toBe(true); // a due word is not a new word
});

test("today's new words: in deck order up to the room; the next deck goes on; a plan deck that is not prepared stops the list", () => {
  const deck = (name: string, n: number, over: Partial<{ ready: boolean; plan: boolean }> = {}) => ({ ready: true, plan: true, ...over, cards: Array.from({ length: n }, (_, i) => `${name}${i + 1}`) });
  expect(pickNew([deck('a', 20), deck('b', 20)], 10)).toEqual({ cards: Array.from({ length: 10 }, (_, i) => `a${i + 1}`), more: true });
  expect(pickNew([deck('a', 3), deck('b', 20)], 5)).toEqual({ cards: ['a1', 'a2', 'a3', 'b1', 'b2'], more: true });
  expect(pickNew([deck('a', 3), deck('b', 2)], 10)).toEqual({ cards: ['a1', 'a2', 'a3', 'b1', 'b2'], more: false });
  expect(pickNew([deck('a', 3)], 0)).toEqual({ cards: [], more: true });
  // The next plan deck is still being prepared: its words wait, and so do the decks after it.
  expect(pickNew([deck('a', 2), deck('b', 5, { ready: false }), deck('c', 5)], 10)).toEqual({ cards: ['a1', 'a2'], more: false });
  // A deck of the learner's own that is still being made is passed over.
  expect(pickNew([deck('a', 2), deck('own', 5, { ready: false, plan: false }), deck('c', 5)], 10)).toEqual({ cards: ['a1', 'a2', 'c1', 'c2', 'c3', 'c4', 'c5'], more: false });
});

test('the check type follows the stage: pick the meaning at stage 1 and 2, fill the gap from stage 3', () => {
  expect([1, 2, 3, 4, 5].map(checkType)).toEqual(['meaning', 'meaning', 'gap', 'gap', 'gap']);
});

test('quick checks: at most 1 in every 5 items, only for a word marked Got it the last time', () => {
  const ids = 'abcdefghijkl'.split('');
  const items = withChecks(ids.map((id) => card(id)), both(ids), new Set());
  expect(shape(items)).toEqual(['a', 'b', 'c', 'd', '?e:meaning', 'f', 'g', 'h', 'i', '?j:meaning', 'k', 'l']);
  // Not Got it the last time (Hard, a check answer, a sentence, new): a card. The next word that fits takes the place.
  const mixed = [card('a'), card('b'), card('c'), card('d'), card('e', { lastKind: 'hard' }), card('f', { lastKind: 'check_right' }), card('g', { lastKind: 'easy', stage: 4 }), card('h'), card('n', { stage: 0, lastKind: null })];
  expect(shape(withChecks(mixed, both('abcdefghn'.split('')), new Set()))).toEqual(['a', 'b', 'c', 'd', 'e', 'f', '?g:gap', 'h', 'n']);
});

test('quick checks: a word checked or skipped today is a card; a word with one check type gets that one; none = a card', () => {
  const ids = 'abcdef'.split('');
  const checks = new Map([['e', [check('e', 'gap')]]]); // stage 2 would get "meaning", but e only has a gap check
  expect(shape(withChecks(ids.map((id) => card(id)), checks, new Set()))).toEqual(['a', 'b', 'c', 'd', '?e:gap', 'f']);
  expect(shape(withChecks(ids.map((id) => card(id)), both(ids), new Set(['e'])))).toEqual(['a', 'b', 'c', 'd', 'e', '?f:meaning']);
  expect(shape(withChecks(ids.map((id) => card(id)), new Map(), new Set()))).toEqual(ids);
});

test('the first round has exactly 2 checks, a meaning and a gap, each right after cards the learner has just seen', () => {
  const ids = Array.from({ length: 10 }, (_, i) => `w${i + 1}`);
  const cards = ids.map((id) => card(id, { stage: 0, lastKind: null }));
  expect(shape(firstRound([], cards, both(ids), new Set()))).toEqual(['w1', 'w2', 'w3', '?w2:meaning', 'w4', 'w5', 'w6', 'w7', '?w6:gap', 'w8', 'w9', 'w10']);
  // 5 words a day: after the 3rd and after the last.
  expect(shape(firstRound([], cards.slice(0, 5), both(ids), new Set()))).toEqual(['w1', 'w2', 'w3', '?w2:meaning', 'w4', 'w5', '?w4:gap']);
  // Read again in the middle (4 words swiped, the first check answered): the rest, with the second check still in its place.
  expect(shape(firstRound(cards.slice(0, 4), cards.slice(4), both(ids), new Set(['w2'])))).toEqual(['w5', 'w6', 'w7', '?w6:gap', 'w8', 'w9', 'w10']);
  // The word of a check has no check: the nearest word seen before it is asked.
  const some = both(ids.filter((id) => id !== 'w2'));
  expect(shape(firstRound([], cards, some, new Set())).slice(0, 4)).toEqual(['w1', 'w2', 'w3', '?w3:meaning']);
  // Both checks were done and the list grew (a Too easy word made room for one more): still 2, no third check.
  expect(shape(firstRound(cards.slice(0, 5), cards.slice(5, 6), both(ids), new Set(['w2', 'w4'])))).toEqual(['w6']);
  // A word swiped Too easy is not asked about: the card just seen is.
  expect(shape(firstRound([cards[0]!, { ...cards[1]!, known: true }], cards.slice(2), both(ids), new Set())).slice(0, 2)).toEqual(['w3', '?w3:meaning']);
  // No checks at all: only cards.
  expect(shape(firstRound([], cards, new Map(), new Set()))).toEqual(ids);
});

test('summary: Got it, Hard and Too easy; a right answer and a good sentence count as Got it, a wrong answer as Hard', () => {
  const at = (s: number) => new Date(Date.UTC(2026, 11, 2, 10, 0, s));
  const n = todayNumbers([
    { cardId: 'a', kind: 'got_it', at: at(0), stage: 2 },
    { cardId: 'b', kind: 'hard', at: at(5), stage: 1 },
    { cardId: 'c', kind: 'too_easy', at: at(10), stage: 0 },
    { cardId: 'd', kind: 'check_right', at: at(15), stage: 3 },
    { cardId: 'e', kind: 'check_wrong', at: at(20), stage: 1 },
    { cardId: 'f', kind: 'use_it', at: at(25), stage: 4 },
    { cardId: 'g', kind: 'easy', at: at(30), stage: 2 }, // rows saved before V2
    { cardId: 'h', kind: 'known', at: at(35), stage: 0 },
  ]);
  expect(n).toMatchObject({ words: 8, gotIt: 4, hard: 2, tooEasy: 2 });
  expect(n).toMatchObject({ easy: 4, known: 2 }); // the V1 names, until the app streams are merged
});
