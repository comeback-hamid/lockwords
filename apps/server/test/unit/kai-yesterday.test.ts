import { expect, test } from 'vitest';

import { buildKaiPrompt, type KaiContext } from '../../src/llm/kai-chat.js';

// Content test 2026-12-10: Kai told a learner who had started minutes before "You practiced a lot yesterday". Kai was
// only told "N reviewed in the last 24 hours" and made "yesterday" of it. Now Kai gets the counts by the learner's own
// review day, and may say "yesterday" only when the day before really had practice.

const ctx = (words: Partial<KaiContext['words']>): KaiContext => ({
  name: 'Maya', learningLanguage: 'English', nativeLanguage: 'Arabic', cefr: 'A1', knownWords: 200, goal: 'travel', goalOther: null, interests: [], notes: [], history: [],
  words: { total: 13, reviewedLastDay: 10, dueNow: 3, sample: [], ...words }, opening: false, firstVisit: false, userText: 'hi',
});

test('Kai is told how many words were practiced today and on the day before, by the learner\'s own day', () => {
  const { user } = buildKaiPrompt(ctx({ reviewedToday: 10, reviewedDayBefore: 0 }));
  expect(user).toContain('10 reviewed today');
  expect(user).toContain('none on the day before');
  expect(user).not.toContain('last 24 hours');
  expect(buildKaiPrompt(ctx({ reviewedToday: 0, reviewedDayBefore: 7 })).user).toContain('7 on the day before');
});

test('the rule: "yesterday" only for practice on the day before; else "today" or "recently"', () => {
  const { system } = buildKaiPrompt(ctx({ reviewedToday: 10, reviewedDayBefore: 0 }));
  expect(system).toMatch(/"yesterday".*only.*day before/i);
  expect(system).toMatch(/"today" or "recently"/);
});

test('an older caller with only the 24-hour count: Kai is told it is recent, never "yesterday"', () => {
  const { user, system } = buildKaiPrompt(ctx({}));
  expect(user).toContain('10 reviewed recently');
  expect(system).toMatch(/"yesterday".*only.*day before/i);
});
