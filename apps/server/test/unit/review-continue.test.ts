import { expect, test } from 'vitest';

// Item 107 follow-up (2026-12-09): every practice type starts one stage earlier, so the stages in this file are one lower than before.
import { continueHas, leftOf, nextItems, practiceOf, newInOrder, withChecks, type Check, type Practiced } from '../../src/review/round.js';

// Round 2 of V2 (docs/v2/round-2.md 6): "Continue" and practice on the same day. The pure parts.
const card = (id: string, over: Partial<{ stage: number; lastKind: string | null }> = {}) => ({ id, stage: 1, lastKind: 'got_it' as string | null, ...over });
const check = (cardId: string, type: 'gap' | 'meaning'): Check => ({ id: `${cardId}-${type}`, cardId, type, prompt: 'p', options: ['a', 'b'], answer: 0, optionsIn: 'native' });
const both = (ids: string[]) => new Map(ids.map((id) => [id, [check(id, 'gap'), check(id, 'meaning')]]));
const shape = (items: { kind: string; card: { id: string }; check?: Check; practice?: boolean }[]) => items.map((i) => (i.kind === 'check' ? `${i.practice ? 'p' : ''}?${i.card.id}:${i.check!.type}` : i.card.id));
const asked = (list: { card: { id: string }; check: Check }[]) => list.map((p) => `${p.card.id}:${p.check.type}`);

test('quick checks among due words: 1 in every 3 items, only for a word marked Got it the last time', () => {
  const ids = 'abcdefghijkl'.split('');
  expect(shape(withChecks(ids.map((id) => card(id)), both(ids), new Set()))).toEqual(['a', 'b', '?c:meaning', 'd', 'e', '?f:meaning', 'g', 'h', '?i:meaning', 'j', 'k', '?l:meaning']);
  // Not Got it the last time (Hard, a check answer, new): a card. The next word that fits takes the place.
  const mixed = [card('a'), card('b'), card('c', { lastKind: 'hard' }), card('d', { lastKind: 'check_right' }), card('e', { lastKind: 'easy', stage: 4 }), card('f'), card('n', { stage: 0, lastKind: null })];
  expect(shape(withChecks(mixed, both('abcdefn'.split('')), new Set()))).toEqual(['a', 'b', 'c', 'd', '?e:gap', 'f', 'n']);
});

test('quick checks: a word checked or skipped today is a card, and the next word that fits is checked', () => {
  const ids = 'abcdef'.split('');
  expect(shape(withChecks(ids.map((id) => card(id)), both(ids), new Set(['c'])))).toEqual(['a', 'b', 'c', '?d:meaning', 'e', 'f']);
});

test('practice: one check per word, Hard words first, the type the word did not have today', () => {
  const words = [card('a'), card('b', { stage: 1, lastKind: 'hard' }), card('c', { stage: 4 }), card('d', { stage: 1, lastKind: 'check_wrong' })];
  // Nothing practiced yet: the type of the word's stage (meaning up to stage 1, gap from 2). Hard and wrong answers first.
  expect(asked(practiceOf(words, both('abcd'.split('')), {}))).toEqual(['b:meaning', 'd:meaning', 'a:meaning', 'c:gap']);
  // A type the word already had today (in the first round or as practice) is not asked again: the other one comes.
  const practiced: Practiced = { a: { meaning: 'right' }, b: { meaning: 'first' }, c: { gap: 'wrong' } };
  expect(asked(practiceOf(words, both('abcd'.split('')), practiced))).toEqual(['b:gap', 'd:meaning', 'a:gap', 'c:meaning']);
});

test('practice: a word that had both checks today, a skipped word and a word with no check are left out', () => {
  const words = [card('a'), card('b'), card('c'), card('d'), card('e')];
  const checks = new Map([...both(['a', 'b', 'c']), ['d', [check('d', 'gap')]]]);
  const practiced: Practiced = { a: { meaning: 'right', gap: 'wrong' }, b: { meaning: 'skip' }, d: { gap: 'first' } };
  expect(asked(practiceOf(words, checks, practiced))).toEqual(['c:meaning']);
  // A word with only one check type gets that one.
  expect(asked(practiceOf([card('d')], checks, {}))).toEqual(['d:gap']);
});

test('a next round is mixed: about 2 practice checks, then a new word', () => {
  const practice = practiceOf('abcdef'.split('').map((id) => card(id)), both('abcdef'.split('')), {});
  const fresh = ['n1', 'n2', 'n3', 'n4', 'n5'].map((id) => card(id, { stage: 0, lastKind: null }));
  expect(shape(nextItems(practice, fresh))).toEqual(['p?a:meaning', 'p?b:meaning', 'n1', 'p?c:meaning', 'p?d:meaning', 'n2', 'p?e:meaning', 'p?f:meaning', 'n3', 'n4', 'n5']);
  // No new word is ready: practice only. No practice: new words only.
  expect(shape(nextItems(practice.slice(0, 3), []))).toEqual(['p?a:meaning', 'p?b:meaning', 'p?c:meaning']);
  expect(shape(nextItems([], fresh.slice(0, 2)))).toEqual(['n1', 'n2']);
  expect(nextItems(practice, fresh).filter((i) => i.kind === 'check').every((i) => i.practice === true)).toBe(true);
});

// Hamid, 2026-12-14: a spare word is no longer first. It is saved at the end of its deck and comes in plan order.
test('the 5 new words of a next round: plan order; a spare word that took the place of a Too easy word waits at the end of its deck', () => {
  const pool = ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 's1', 'x1', 's2'].map((id) => ({ id })); // s1 ends its deck, x1 starts the next
  expect(newInOrder(pool, 5).map((c) => c.id)).toEqual(['w1', 'w2', 'w3', 'w4', 'w5']);
  expect(newInOrder(pool.slice(5), 5).map((c) => c.id)).toEqual(['w6', 's1', 'x1', 's2']);
  expect(newInOrder(pool.slice(0, 3), 5).map((c) => c.id)).toEqual(['w1', 'w2', 'w3']);
});

test('what is left of a next round: a practice check that was not done yet, a new word that was not swiped yet', () => {
  const next = { n: 2, items: [{ cardId: 'a', checkId: 'a-meaning', type: 'meaning' as const }, { cardId: 'b', checkId: 'b-gap', type: 'gap' as const }, { cardId: 'n1' }, { cardId: 'n2' }] };
  expect(leftOf(next, {}, new Set(['n1', 'n2'])).map((i) => i.cardId)).toEqual(['a', 'b', 'n1', 'n2']);
  // a was answered, b skipped, n1 swiped (it is not a new word any more).
  expect(leftOf(next, { a: { meaning: 'right' }, b: { gap: 'skip' } }, new Set(['n2'])).map((i) => i.cardId)).toEqual(['n2']);
  // b had its meaning check in the first round: its gap practice is still to do.
  expect(leftOf(next, { a: { meaning: 'wrong' }, b: { meaning: 'first' } }, new Set()).map((i) => i.cardId)).toEqual(['b']);
});

test('Continue has something: a new word that waits, or a word with a check it did not have today', () => {
  expect(continueHas({ waiting: 1, words: [], checks: new Map(), practiced: {} })).toBe(true);
  expect(continueHas({ waiting: 0, words: [card('a')], checks: both(['a']), practiced: {} })).toBe(true);
  // Both checks done today, or skipped, or no check: nothing to practice. No new word either: no Continue.
  expect(continueHas({ waiting: 0, words: [card('a'), card('b'), card('c')], checks: both(['a', 'b']), practiced: { a: { gap: 'right', meaning: 'first' }, b: { gap: 'skip' } } })).toBe(false);
  expect(continueHas({ waiting: 0, words: [], checks: new Map(), practiced: {} })).toBe(false);
});
