import { expect, test } from 'vitest';

import { ProfileSchema, WORDS_PER_DAY } from '../../src/onboarding/profile.js';

// V3 (Hamid, 2026-12-08; docs/product.md 7.0 "Words a day comes before the chat: 5, 10, 15 or 20"): 20 is a new pace.
test('words a day: 20 is taken, like 5, 10 and 15; other numbers are not', () => {
  expect(WORDS_PER_DAY).toEqual([5, 10, 15, 20]);
  const base = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', knownWords: null, cefr: null, goal: 'work', goalOther: null, interests: [] };
  expect(ProfileSchema.safeParse({ ...base, wordsPerDay: 20 }).success).toBe(true);
  expect(ProfileSchema.safeParse({ ...base, wordsPerDay: 25 }).success).toBe(false);
});
