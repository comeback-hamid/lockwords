import { expect, test } from 'vitest';

import { EXTRA_ITEMS, extraRound, lateWords, MIN_ITEMS } from '../../src/review/round.js';

// Item 128 (Hamid, 2026-12-09): "every round has at least 10 cards" (docs/product.md 7.2).
const words = (prefix: string, n: number) => Array.from({ length: n }, (_, k) => ({ id: `${prefix}${k + 1}` }));
const shape = (items: ReturnType<typeof extraRound<{ id: string }, { id: string }>>) => items.map((i) => `${i.kind === 'card' && i.practice ? 'early' : 'new'}:${i.card.id}`);

test('the number of a round is 10, in one place', () => {
  expect(MIN_ITEMS).toBe(10);
  expect(EXTRA_ITEMS).toBe(MIN_ITEMS);
});

test('what a short round is missing is filled like an extra round: early reviews and new words in turns', () => {
  expect(shape(extraRound(words('e', 5), words('n', 5), 4))).toEqual(['early:e1', 'new:n1', 'early:e2', 'new:n2']);
  expect(shape(extraRound(words('e', 5), words('n', 5), 3))).toEqual(['early:e1', 'new:n1', 'early:e2']);
  expect(shape(extraRound(words('e', 1), words('n', 5), 4))).toEqual(['early:e1', 'new:n1', 'new:n2', 'new:n3']); // one side is short: the other fills
  expect(shape(extraRound(words('e', 5), [], 3))).toEqual(['early:e1', 'early:e2', 'early:e3']);
  expect(shape(extraRound([], words('n', 2), 4))).toEqual(['new:n1', 'new:n2']); // what there is
  expect(extraRound(words('e', 5), words('n', 5), 0)).toEqual([]);
});

test('late words: only a few new words are left of a day that was started, and no word is due', () => {
  expect(lateWords({ started: true, due: 0, fresh: 2, left: 2 })).toBe(true);
  expect(lateWords({ started: true, due: 0, fresh: 2, left: 9 })).toBe(true); // with the practice that waits: still short
  expect(lateWords({ started: true, due: 0, fresh: 10, left: 10 })).toBe(false); // a full round of its own
  expect(lateWords({ started: false, due: 0, fresh: 5, left: 7 })).toBe(false); // the day's own round, not started: it keeps the day's number
  expect(lateWords({ started: true, due: 1, fresh: 2, left: 3 })).toBe(false); // a due word is reviewed in today's own round
  expect(lateWords({ started: true, due: 0, fresh: 0, left: 0 })).toBe(false);
});
