import { GOALS } from '@/onboarding/goals';

// Walkthrough 2026-12-08: "School" and "Pass an exam" had the same icon. Figma O8 (6062:16355): School = Icon/book,
// Pass an exam = Icon/check.
test('every goal has its own icon', () => {
  const icons = GOALS.map((g) => g.icon);
  expect(new Set(icons).size).toBe(icons.length);
});

test('School and Pass an exam use the icons of Figma O8', () => {
  expect(GOALS.find((g) => g.value === 'school')?.icon).toBe('books');
  expect(GOALS.find((g) => g.value === 'exam')?.icon).toBe('check');
});
