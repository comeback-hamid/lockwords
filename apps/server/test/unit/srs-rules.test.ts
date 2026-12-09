import { expect, test } from 'vitest';

import { applySwipe, canSwipe } from '../../src/review/srs.js';

const now = new Date('2026-11-20T10:00:00Z');
const dayEnd = new Date('2026-11-21T04:00:00Z');
const days = (n: number) => new Date(now.getTime() + n * 86_400_000);
const card = (over: Partial<{ stage: number; known: boolean; hard: boolean; dueAt: Date | null; misses: number }> = {}) => ({ stage: 0, known: false, hard: false, dueAt: null, ...over });
const none = { swipesToday: [] as ('easy' | 'hard' | 'known')[], newStartedToday: 0 };

// Item 107 (2026-12-09) replaced the rule "Easy on a new card gives stage 2": a new card is planted as a seed.
test('Easy on a new card plants a seed, back in 1 day; other cards go up one stage', () => {
  expect(applySwipe(card(), 'easy', now)).toMatchObject({ stage: 0, plantedAt: now, backInDays: 1, dueAt: days(1) });
  expect(applySwipe(card({ stage: 1 }), 'easy', now)).toMatchObject({ stage: 2, backInDays: 7 });
  expect(applySwipe(card({ stage: 2 }), 'easy', now)).toMatchObject({ stage: 3, backInDays: 30 });
  expect(applySwipe(card({ stage: 5 }), 'easy', now)).toMatchObject({ stage: 5, backInDays: 90 });
});

// Item 107 replaced "hard until stage 3" and "Hard sends a word to stage 1".
test('a hard word stays hard until it is remembered twice in a row; known clears it; Hard keeps the stage', () => {
  expect(applySwipe(card({ stage: 1, hard: true, misses: 1 }), 'easy', now)).toMatchObject({ stage: 2, hard: true, misses: 0 });
  expect(applySwipe(card({ stage: 2, hard: true, misses: 0 }), 'easy', now)).toMatchObject({ stage: 3, hard: false });
  expect(applySwipe(card({ stage: 1, hard: true }), 'known', now)).toMatchObject({ known: true, hard: false });
  expect(applySwipe(card({ stage: 4 }), 'hard', now)).toMatchObject({ stage: 4, hard: true, backInDays: 1 });
});

test('a card can be swiped only when it is in today’s round', () => {
  expect(canSwipe(card(), none, dayEnd)).toBe(true); // new
  expect(canSwipe(card(), { ...none, newStartedToday: 10, newLimit: 10 }, dayEnd)).toBe(false); // today's new words are used up (V2: 5, 10 or 15 a day)
  expect(canSwipe(card(), { ...none, newStartedToday: 9, newLimit: 10 }, dayEnd)).toBe(true);
  expect(canSwipe(card({ stage: 2, dueAt: new Date('2026-11-21T03:00:00Z') }), none, dayEnd)).toBe(true); // due before the day ends
  expect(canSwipe(card({ stage: 2, dueAt: days(5) }), none, dayEnd)).toBe(false); // not due
  expect(canSwipe(card({ stage: 2, dueAt: days(-1), known: true }), none, dayEnd)).toBe(false); // known
});

test('a card is swiped once a day: a Hard word does not come back the same day (Hamid, 2026-11-24)', () => {
  const afterHard = card({ stage: 1, hard: true, dueAt: days(1) });
  expect(canSwipe(afterHard, { ...none, swipesToday: ['hard'] }, dayEnd)).toBe(false);
  expect(canSwipe(card({ stage: 2, dueAt: days(3) }), { ...none, swipesToday: ['easy'] }, dayEnd)).toBe(false); // a double send
});
