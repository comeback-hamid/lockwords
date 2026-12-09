import { expect, test } from 'vitest';

import { earlyOf, extraRound, EXTRA_ITEMS, gapFrom, practiceLadder, typeFor, typesNow } from '../../src/review/round.js';
import { todayNumbers } from '../../src/review/summary.js';

// Item 107 follow-up (Hamid, 2026-12-09): practice shows early, and an extra round always has words.
// docs/product.md 7.2 (the ladder) and 7.5 (extra rounds).

test('the ladder starts one stage earlier: a seed gets pick the meaning, the next type comes a stage sooner', () => {
  const types = (level: Parameters<typeof practiceLadder>[0]) => [0, 1, 2, 3, 4, 5].map((stage) => typeFor(stage, practiceLadder(level)));
  expect(types('a1')).toEqual(['meaning', 'meaning', 'spell', 'gap', 'gap', 'gap']);
  expect(types('a2')).toEqual(['meaning', 'spell', 'gap', 'gap', 'gap', 'gap']);
  expect(types('b1')).toEqual(['meaning', 'gap', 'gap', 'sentence', 'sentence', 'sentence']);
  // An app from before V3 batch 3: pick the meaning, then fill the gap.
  const old = (level: Parameters<typeof gapFrom>[0]) => [0, 1, 2, 3, 4, 5].map((stage) => typeFor(stage, gapFrom(level)));
  expect(old('a0')).toEqual(['meaning', 'meaning', 'meaning', 'gap', 'gap', 'gap']);
  expect(old('a2')).toEqual(['meaning', 'meaning', 'gap', 'gap', 'gap', 'gap']);
  expect(old('b2')).toEqual(['meaning', 'gap', 'gap', 'gap', 'gap', 'gap']);
  expect([0, 1, 2, 3].map((stage) => typeFor(stage))).toEqual(['meaning', 'meaning', 'gap', 'gap']); // no level known
});

test('a seed has a practice type of its own (pick the meaning); Make a sentence is never a seed\'s type', () => {
  for (const level of ['a0', 'a1', 'a2', 'b1', 'b2', 'c1'] as const) {
    expect(typesNow({ stage: 0 }, practiceLadder(level))).toEqual(['meaning']);
    expect(typesNow({ stage: 0 }, gapFrom(level))).toEqual(['meaning']);
  }
  expect(typesNow({ stage: 1 }, practiceLadder('b1'))).toEqual(['meaning', 'gap', 'sentence']);
  // The heavy type starts later than the light ones, at every level that has it.
  const ladder = practiceLadder('b2');
  expect(ladder.find((t) => t.type === 'sentence')!.from).toBeGreaterThan(ladder.find((t) => t.type === 'gap')!.from);
});

const card = (id: string) => ({ id, stage: 1 });
test('an extra round: about half new words and half early reviews, taking turns; early reviews first', () => {
  const early = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7'].map(card), fresh = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7'].map(card);
  const items = extraRound(early, fresh);
  expect(items).toHaveLength(EXTRA_ITEMS);
  expect(items.map((i) => `${i.practice ? 'p:' : ''}${i.card.id}`)).toEqual(['p:e1', 'n1', 'p:e2', 'n2', 'p:e3', 'n3', 'p:e4', 'n4', 'p:e5', 'n5']);
  expect(items.every((i) => i.kind === 'card')).toBe(true);
});

test('an extra round: no word waits → all new; no new word → all early reviews; one side short → the other fills it', () => {
  const twelve = Array.from({ length: 12 }, (_, i) => card(`w${i}`));
  expect(extraRound([], twelve).map((i) => i.card.id)).toEqual(twelve.slice(0, 10).map((c) => c.id));
  expect(extraRound([], twelve).some((i) => i.practice)).toBe(false);
  expect(extraRound(twelve, []).map((i) => i.card.id)).toEqual(twelve.slice(0, 10).map((c) => c.id));
  expect(extraRound(twelve, []).every((i) => i.practice)).toBe(true);
  expect(extraRound([card('e1'), card('e2')], twelve).map((i) => `${i.practice ? 'p:' : ''}${i.card.id}`)).toEqual(['p:e1', 'w0', 'p:e2', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7']);
  expect(extraRound([], [])).toEqual([]);
});

test('early reviews: the nearest day first, never a word met or judged today; with nothing else left, today\'s words again', () => {
  const waits = ['a', 'b', 'c', 'd'].map(card); // nearest due day first, as the store reads them
  expect(earlyOf(waits, new Set(['b']), { c: { card: 'right' } }, false)).toEqual({ words: [card('a'), card('d')], again: false });
  // Every word that waits was met today, and no new word is left: they come again.
  expect(earlyOf(waits, new Set(['a', 'b', 'c', 'd']), {}, false)).toEqual({ words: waits, again: true });
  // A new word is left: the round is new words only.
  expect(earlyOf(waits, new Set(['a', 'b', 'c', 'd']), {}, true)).toEqual({ words: [], again: false });
});

test('today\'s numbers: an early review that was remembered counts as watered, once per word', () => {
  const at = new Date('2026-12-09T10:00:00Z');
  const events = [{ cardId: 'a', kind: 'hard' as const, at, stage: 1, fresh: false, from: 1 }];
  expect(todayNumbers(events, ['a', 'b', 'c'])).toMatchObject({ watered: 3, planted: 0, hard: 1, gotIt: 0 });
  expect(todayNumbers([], [])).toMatchObject({ watered: 0, words: 0 });
});
