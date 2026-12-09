import { expect, test } from 'vitest';

// Item 107 follow-up (2026-12-09): every practice type starts one stage earlier, so the stages in this file are one lower than before.
import { backItems, checkType, fillOf, gapFrom, practiceCheck, typeFor, withChecks, type Check } from '../../src/review/round.js';

// V3 batch 0 (Hamid, 2026-12-08): the practice type fits the level, with the two check types the app has today.
// A0 and A1: pick the meaning until the word is at stage 4. A2: fill the gap from stage 3 (the rule before). B1 and up:
// fill the gap from stage 2. docs/product.md 7.2 "Practice type per level".
const check = (cardId: string, type: 'gap' | 'meaning'): Check => ({ id: `${cardId}-${type}`, cardId, type, prompt: 'p', options: ['a', 'b'], answer: 0, optionsIn: 'native' });
const both = (ids: string[]) => new Map(ids.map((id) => [id, [check(id, 'gap'), check(id, 'meaning')]]));

test('the stage where fill the gap starts, per level', () => {
  expect(['a0', 'a1', 'a2', 'b1', 'b2', 'c1', 'c2'].map((l) => gapFrom(l as never))).toEqual([3, 3, 2, 1, 1, 1, 1]);
});

test('the check type of a stage, per level; the old checkType is the A2 rule', () => {
  expect([0, 1, 2, 3, 4].map((s) => typeFor(s, gapFrom('a1')))).toEqual(['meaning', 'meaning', 'meaning', 'gap', 'gap']);
  expect([0, 1, 2, 3, 4].map((s) => typeFor(s, gapFrom('a2')))).toEqual([0, 1, 2, 3, 4].map((s) => checkType(s)));
  expect([0, 1, 2, 3, 4].map((s) => typeFor(s, gapFrom('b1')))).toEqual(['meaning', 'gap', 'gap', 'gap', 'gap']);
});

test('a normal round, a practice check and the fill use the level', () => {
  const card = { id: 'w', stage: 2, lastKind: 'got_it' };
  const items = (from: number) => withChecks([{ id: 'a', stage: 1 }, { id: 'b', stage: 1 }, card], both(['w']), new Set(), from);
  expect(items(gapFrom('a1'))[2]).toMatchObject({ kind: 'check', check: { type: 'meaning' } });
  expect(items(gapFrom('b1'))[2]).toMatchObject({ kind: 'check', check: { type: 'gap' } });
  expect(practiceCheck({ id: 'w', stage: 1 }, both(['w']).get('w'), {}, gapFrom('b2'))!.type).toBe('gap');
  expect(practiceCheck({ id: 'w', stage: 1 }, both(['w']).get('w'), {}, gapFrom('a0'))!.type).toBe('meaning');
  expect(fillOf([{ id: 'w', stage: 1 }], both(['w']), {}, new Set(), 1, gapFrom('c1'))[0]!.check.type).toBe('gap');
  expect(backItems([{ id: 'w', stage: 1, lastKind: 'got_it' }], both(['w']), {}, gapFrom('b1')).first[0]).toMatchObject({ kind: 'check', check: { type: 'gap' } });
});

test('without a level the rule is as before (A2)', () => {
  expect(practiceCheck({ id: 'w', stage: 1 }, both(['w']).get('w'), {})!.type).toBe('meaning');
  expect(practiceCheck({ id: 'w', stage: 2 }, both(['w']).get('w'), {})!.type).toBe('gap');
});
