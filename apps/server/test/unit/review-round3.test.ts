import { expect, test } from 'vitest';

// Item 107 follow-up (2026-12-09): every practice type starts one stage earlier, so the stages in this file are one lower than before.
import { fillOf, practiceCheck, practiceOf, waitingOf, type Check, type Practiced } from '../../src/review/round.js';

// Round 3 of V2 (docs/v2/round-3.md C and G): the fill of a short round and the practice check that waits. The pure parts.
const card = (id: string, over: Partial<{ stage: number; lastKind: string | null; hard: boolean }> = {}) => ({ id, stage: 1, lastKind: 'got_it' as string | null, hard: false, ...over });
const check = (cardId: string, type: 'gap' | 'meaning'): Check => ({ id: `${cardId}-${type}`, cardId, type, prompt: 'p', options: ['a', 'b'], answer: 0, optionsIn: 'native' });
const both = (ids: string[]) => new Map(ids.map((id) => [id, [check(id, 'gap'), check(id, 'meaning')]]));
const asked = (list: { card: { id: string }; check: Check }[]) => list.map((p) => `${p.card.id}:${p.check.type}`);

test('fill: Hard words first (hard now, or last swiped Hard or answered wrong), then the given order; words in the round are left out; at most the count', () => {
  const words = [card('a'), card('b', { hard: true }), card('c'), card('d', { lastKind: 'check_wrong' }), card('e', { stage: 4 }), card('f')];
  expect(asked(fillOf(words, both('abcdef'.split('')), {}, new Set(['c']), 4))).toEqual(['b:meaning', 'd:meaning', 'a:meaning', 'e:gap']);
  expect(fillOf(words, both('abcdef'.split('')), {}, new Set(), 0)).toEqual([]);
  // The round-2 rules hold: a type had today is not asked again, a skipped word and a word with no check are left out.
  const practiced: Practiced = { a: { meaning: 'right', gap: 'first' }, b: { meaning: 'skip' }, e: { gap: 'wrong' } };
  expect(asked(fillOf(words, new Map([...both(['a', 'b', 'c', 'e', 'f'])]), practiced, new Set(), 10))).toEqual(['c:meaning', 'e:meaning', 'f:meaning']);
});

test('a practice check that waits (`later`) is the one the word is practiced with, and it is not done yet', () => {
  expect(practiceCheck(card('a'), [check('a', 'gap'), check('a', 'meaning')], { gap: 'later' })?.type).toBe('gap');
  expect(practiceCheck(card('a'), [check('a', 'gap'), check('a', 'meaning')], { meaning: 'right', gap: 'later' })?.type).toBe('gap');
  // Next round's practice takes the waiting check, not a third one.
  expect(asked(practiceOf([card('a'), card('b')], both(['a', 'b']), { a: { gap: 'later', meaning: 'first' }, b: { meaning: 'later' } }))).toEqual(['a:gap', 'b:meaning']);
  expect(waitingOf({ a: { gap: 'later', meaning: 'first' }, b: { meaning: 'right' }, c: { meaning: 'later', gap: 'later' } })).toEqual([['a', 'gap'], ['c', 'meaning'], ['c', 'gap']]);
});
