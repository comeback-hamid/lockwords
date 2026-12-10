import { expect, test } from 'vitest';

// Item 107 follow-up (2026-12-09): every practice type starts one stage earlier, so the stages in this file are one lower than before.
import { backItems, fillOf, gapFrom, practiceCheck, practiceLadder, sentenceFirst, spellable, spelledRight, typeFor, withChecks, type Check } from '../../src/review/round.js';

// V3 batch 3 (Hamid, 2026-12-08; docs/product.md 7.0 "Practice" and 7.2 "V3 batch 3"): Spell it for A0–A2, Make a
// sentence for B1 and up, only for an app that shows them (an older app keeps the two types of batch 0).
const all = (ids: string[]) => new Map(ids.map((id) => [id, (['meaning', 'gap', 'spell', 'sentence'] as const).map((type): Check => ({ id: `${id}-${type}`, cardId: id, type, prompt: id, options: [], answer: 0, optionsIn: 'target' }))]));

test('the check type of a stage per level, with the V3 types', () => {
  expect([0, 1, 2, 3, 4].map((s) => typeFor(s, practiceLadder('a0')))).toEqual(['meaning', 'meaning', 'spell', 'gap', 'gap']);
  expect([0, 1, 2, 3, 4].map((s) => typeFor(s, practiceLadder('a1')))).toEqual(['meaning', 'meaning', 'spell', 'gap', 'gap']);
  expect([0, 1, 2, 3, 4].map((s) => typeFor(s, practiceLadder('a2')))).toEqual(['meaning', 'spell', 'gap', 'gap', 'gap']);
  expect([0, 1, 2, 3, 4].map((s) => typeFor(s, practiceLadder('b1')))).toEqual(['meaning', 'gap', 'gap', 'sentence', 'sentence']);
  expect([0, 1, 2, 3, 4].map((s) => typeFor(s, practiceLadder('c2')))).toEqual(['meaning', 'gap', 'gap', 'sentence', 'sentence']);
  // An older app: the batch 0 numbers, never a new type.
  expect([0, 1, 2, 3, 4].map((s) => typeFor(s, gapFrom('a1')))).toEqual(['meaning', 'meaning', 'meaning', 'gap', 'gap']);
});

test('a word that had one type today gets another of its level next; never a type of another level', () => {
  const checks = all(['w']).get('w');
  expect(practiceCheck({ id: 'w', stage: 2 }, checks, {}, practiceLadder('a1'))!.type).toBe('spell');
  expect(practiceCheck({ id: 'w', stage: 2 }, checks, { spell: 'first' }, practiceLadder('a1'))!.type).toBe('meaning');
  expect(practiceCheck({ id: 'w', stage: 2 }, checks, { spell: 'first', meaning: 'right' }, practiceLadder('a1'))!.type).toBe('gap');
  expect(practiceCheck({ id: 'w', stage: 3 }, checks, { sentence: 'right', meaning: 'right', gap: 'right' }, practiceLadder('b1'))).toBeUndefined();
  expect(practiceCheck({ id: 'w', stage: 3 }, checks, {}, gapFrom('b1'))!.type).toBe('gap'); // older app: no sentence
  expect(withChecks([{ id: 'x', stage: 1 }, { id: 'y', stage: 1 }, { id: 'w', stage: 1, lastKind: 'got_it' }], all(['w']), new Set(), practiceLadder('a2'))[2]).toMatchObject({ kind: 'check', check: { type: 'spell' } });
  expect(fillOf([{ id: 'w', stage: 4 }], all(['w']), {}, new Set(), 1, practiceLadder('b2'))[0]!.check.type).toBe('sentence');
  expect(backItems([{ id: 'w', stage: 2, lastKind: 'got_it' }], all(['w']), {}, practiceLadder('a0')).first[0]).toMatchObject({ kind: 'check', check: { type: 'spell' } });
});

test('spell it: the same letters, case and spaces aside; marks count', () => {
  expect(spelledRight('salario', ' Salario ')).toBe(true);
  expect(spelledRight('la cuenta', 'lacuenta')).toBe(true);
  expect(spelledRight('café', 'cafe')).toBe(false);
  expect(spelledRight('salario', 'salaro')).toBe(false);
  expect(spelledRight('salario', '')).toBe(false);
});

// Walkthrough 2026-12-08: a B2 learner got no Make a sentence in 4 rounds. A practice answer never moves a word (once
// a day), and a new word swiped Got it is at stage 2, so stage 4 is about 10 days away. From stage 2, B1 and up get
// Make a sentence first for one word in three (by the word, so it is the same all day), and a word that had another
// type today gets Make a sentence next, before the easier pick the meaning.
test('B1 and up: Make a sentence comes in the first days', () => {
  const ids = Array.from({ length: 12 }, (_, i) => `card-${i}`);
  const map = all(ids);
  const firsts = ids.map((id) => practiceCheck({ id, stage: 1 }, map.get(id), {}, practiceLadder('b2'))!.type);
  expect(firsts.filter((t) => t === 'sentence').length).toBe(ids.filter(sentenceFirst).length);
  expect(firsts.filter((t) => t === 'sentence').length).toBeGreaterThanOrEqual(2);
  expect(new Set(firsts)).toEqual(new Set(['gap', 'sentence']));
  // The same word gets the same first type every time.
  expect(ids.map((id) => practiceCheck({ id, stage: 1 }, map.get(id), {}, practiceLadder('b2'))!.type)).toEqual(firsts);
  // The second check of the day is Make a sentence (or fill the gap for a word that had the sentence first).
  for (const [at, id] of ids.entries()) {
    const second = practiceCheck({ id, stage: 1 }, map.get(id), { [firsts[at]!]: 'right' }, practiceLadder('b2'))!.type;
    expect(second).toBe(firsts[at] === 'sentence' ? 'gap' : 'sentence');
  }
  // A normal round's check follows the same rule.
  const w = ids.find(sentenceFirst)!;
  expect(withChecks([{ id: 'x', stage: 1 }, { id: 'y', stage: 1 }, { id: w, stage: 1, lastKind: 'got_it' }], map, new Set(), practiceLadder('b1'))[2]).toMatchObject({ kind: 'check', check: { type: 'sentence' } });
  // A seed stays pick the meaning; A0–A2 and an older app never get it.
  expect(practiceCheck({ id: w, stage: 0 }, map.get(w), {}, practiceLadder('b1'))!.type).toBe('meaning');
  expect(practiceCheck({ id: w, stage: 1 }, map.get(w), {}, practiceLadder('a2'))!.type).toBe('spell');
  expect(practiceCheck({ id: w, stage: 1 }, map.get(w), {}, gapFrom('b1'))!.type).toBe('gap');
});

// Content test 2026-12-10: Spell it only for items of 1 or 2 words.
test('spellable: 1 or 2 words; a longer phrase is not spelled', () => {
  expect(spellable('March')).toBe(true);
  expect(spellable('go on')).toBe(true);
  expect(spellable('  look   after ')).toBe(true);
  expect(spellable('我的车坏了')).toBe(true); // no spaces: one item
  expect(spellable('at the end')).toBe(false);
  expect(spellable('Nice to see you again')).toBe(false);
  expect(spellable('at the end of August')).toBe(false);
});

test('a long item has no Spell it: the round takes the latest type its stage allows, never one whose stage has not come', () => {
  // A2, stage 1: the type is Spell it; without it, pick the meaning (fill the gap starts at stage 2), whatever the row order.
  const noSpell = (order: Check['type'][]) => new Map([['w', order.map((type): Check => ({ id: `w-${type}`, cardId: 'w', type, prompt: 'nice to see you again', options: [], answer: 0, optionsIn: 'target' }))]]);
  const round = (order: Check['type'][], stage: number) => withChecks([{ id: 'x', stage: 1 }, { id: 'y', stage: 1 }, { id: 'w', stage, lastKind: 'got_it' }], noSpell(order), new Set(), practiceLadder('a2'))[2];
  expect(round(['gap', 'meaning'], 1)).toMatchObject({ kind: 'check', check: { type: 'meaning' } });
  expect(round(['meaning', 'gap'], 1)).toMatchObject({ kind: 'check', check: { type: 'meaning' } });
  // At stage 2 fill the gap is its own type.
  expect(round(['meaning', 'gap'], 2)).toMatchObject({ kind: 'check', check: { type: 'gap' } });
});
