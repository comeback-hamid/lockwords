import { expect, test } from 'vitest';

import { backItems, fillOf, gapFrom, practiceCheck, practiceLadder, spelledRight, typeFor, withChecks, type Check } from '../../src/review/round.js';

// V3 batch 3 (Hamid, 2026-12-08; docs/product.md 7.0 "Practice" and 7.2 "V3 batch 3"): Spell it for A0–A2, Make a
// sentence for B1 and up, only for an app that shows them (an older app keeps the two types of batch 0).
const all = (ids: string[]) => new Map(ids.map((id) => [id, (['meaning', 'gap', 'spell', 'sentence'] as const).map((type): Check => ({ id: `${id}-${type}`, cardId: id, type, prompt: id, options: [], answer: 0, optionsIn: 'target' }))]));

test('the check type of a stage per level, with the V3 types', () => {
  expect([1, 2, 3, 4, 5].map((s) => typeFor(s, practiceLadder('a0')))).toEqual(['meaning', 'meaning', 'spell', 'gap', 'gap']);
  expect([1, 2, 3, 4, 5].map((s) => typeFor(s, practiceLadder('a1')))).toEqual(['meaning', 'meaning', 'spell', 'gap', 'gap']);
  expect([1, 2, 3, 4, 5].map((s) => typeFor(s, practiceLadder('a2')))).toEqual(['meaning', 'spell', 'gap', 'gap', 'gap']);
  expect([1, 2, 3, 4, 5].map((s) => typeFor(s, practiceLadder('b1')))).toEqual(['meaning', 'gap', 'gap', 'sentence', 'sentence']);
  expect([1, 2, 3, 4, 5].map((s) => typeFor(s, practiceLadder('c2')))).toEqual(['meaning', 'gap', 'gap', 'sentence', 'sentence']);
  // An older app: the batch 0 numbers, never a new type.
  expect([1, 2, 3, 4, 5].map((s) => typeFor(s, gapFrom('a1')))).toEqual(['meaning', 'meaning', 'meaning', 'gap', 'gap']);
});

test('a word that had one type today gets another of its level next; never a type of another level', () => {
  const checks = all(['w']).get('w');
  expect(practiceCheck({ id: 'w', stage: 3 }, checks, {}, practiceLadder('a1'))!.type).toBe('spell');
  expect(practiceCheck({ id: 'w', stage: 3 }, checks, { spell: 'first' }, practiceLadder('a1'))!.type).toBe('meaning');
  expect(practiceCheck({ id: 'w', stage: 3 }, checks, { spell: 'first', meaning: 'right' }, practiceLadder('a1'))!.type).toBe('gap');
  expect(practiceCheck({ id: 'w', stage: 4 }, checks, { sentence: 'right', meaning: 'right', gap: 'right' }, practiceLadder('b1'))).toBeUndefined();
  expect(practiceCheck({ id: 'w', stage: 4 }, checks, {}, gapFrom('b1'))!.type).toBe('gap'); // older app: no sentence
  expect(withChecks([{ id: 'x', stage: 1 }, { id: 'y', stage: 1 }, { id: 'w', stage: 2, lastKind: 'got_it' }], all(['w']), new Set(), practiceLadder('a2'))[2]).toMatchObject({ kind: 'check', check: { type: 'spell' } });
  expect(fillOf([{ id: 'w', stage: 5 }], all(['w']), {}, new Set(), 1, practiceLadder('b2'))[0]!.check.type).toBe('sentence');
  expect(backItems([{ id: 'w', stage: 3, lastKind: 'got_it' }], all(['w']), {}, practiceLadder('a0')).first[0]).toMatchObject({ kind: 'check', check: { type: 'spell' } });
});

test('spell it: the same letters, case and spaces aside; marks count', () => {
  expect(spelledRight('salario', ' Salario ')).toBe(true);
  expect(spelledRight('la cuenta', 'lacuenta')).toBe(true);
  expect(spelledRight('café', 'cafe')).toBe(false);
  expect(spelledRight('salario', 'salaro')).toBe(false);
  expect(spelledRight('salario', '')).toBe(false);
});
