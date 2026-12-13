import { expect, test } from 'vitest';

import type { Profile } from '../../src/onboarding/profile.js';
import { levelCode } from '../../src/plan/template.js';

// Hamid, 2026-12-13: when the word test says a HIGHER level than the learner picked, the plan takes the test's level.
// When the test is LOWER than the pick, the plan meets in between as before (one level toward the test when they are
// two or more apart; one apart: the pick).
type Level = Profile['level'];
const higher: [Level, string, string][] = [
  ['beginner', 'A2', 'a2'],
  ['beginner', 'B1', 'b1'],
  ['beginner', 'B2', 'b2'],
  ['some_basics', 'B1', 'b1'],
  ['intermediate', 'B2', 'b2'],
  ['intermediate', 'C1', 'c1'],
  ['advanced', 'C1', 'c1'],
  ['advanced', 'C2', 'c2'],
];
test.each(higher)('test higher than the pick: pick %s, test %s → plan %s (the test)', (level, cefr, plan) => {
  expect(levelCode({ level, cefr })).toBe(plan);
});

const lower: [Level, string, string][] = [
  ['advanced', 'A2', 'b1'],
  ['advanced', 'B1', 'b2'],
  ['intermediate', 'A2', 'b1'],
  ['intermediate', 'A1', 'a2'],
  ['some_basics', 'A1', 'a2'],
];
test.each(lower)('test lower than the pick: pick %s, test %s → plan %s (in between)', (level, cefr, plan) => {
  expect(levelCode({ level, cefr })).toBe(plan);
});
