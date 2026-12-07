import { expect, test } from 'vitest';

import { onboardingPrompt } from '../../src/kai/onboarding.js';
import { buildKaiPrompt, type KaiContext } from '../../src/llm/kai-chat.js';
import { openerPrompt } from '../../src/llm/kai-opener.js';
import { nameRule } from '../../src/llm/name.js';
import type { Learner } from '../../src/plan/learner.js';

// Hamid's bug of 2026-12-07: learning Arabic, Kai wrote "يا حامد" for "Hamid". His name in Arabic script is حمید.
// A name in Latin letters can stand for more than one name in another script, so Kai never spells it in another
// alphabet: it writes the name exactly as the learner typed it.

test('the rule names the name as typed and forbids another alphabet', () => {
  const rule = nameRule('Hamid');
  expect(rule).toContain('"Hamid"');
  expect(rule).toMatch(/exactly as/i);
  expect(rule).toMatch(/never .*another (alphabet|script)/i);
  expect(nameRule(null)).toBe('');
  expect(nameRule('  ')).toBe('');
});

test('the Kai chat (tab and New words) carries the rule', () => {
  const ctx: KaiContext = { name: 'Hamid', learningLanguage: 'Arabic', nativeLanguage: 'English', cefr: 'A1', knownWords: 100, goal: 'travel', goalOther: null, interests: [], notes: [], history: [], words: { total: 5, reviewedLastDay: 0, dueNow: 5, sample: [] }, opening: false, firstVisit: false, userText: 'Quiz me' };
  const p = buildKaiPrompt(ctx);
  expect(p.system + p.user).toContain(nameRule('Hamid'));
  const none = buildKaiPrompt({ ...ctx, name: null });
  expect(none.system + none.user).not.toMatch(/exactly as the learner typed/i);
});

test("the Kai tab's daily opener carries the rule", () => {
  const p = openerPrompt({ kind: 'fun_fact', learningLanguage: 'Arabic', nativeLanguage: 'English', cefr: 'A1', name: 'Hamid', word: { word: 'لاحقا', translation: 'later', example: 'أراك لاحقا.' } });
  expect(p.system + p.prompt).toContain(nameRule('Hamid'));
});

test('the onboarding chat carries the rule', () => {
  const learner: Learner = { learningLanguage: 'ar', nativeLanguage: 'en', level: 'beginner', knownWords: 100, cefr: 'A1', goal: 'travel', goalOther: null, exam: null, wordsPerDay: 10, name: 'Hamid', occupation: null, targetDate: null, targetNote: null, firstWords: null };
  const p = onboardingPrompt({ learner, turns: [], today: '2026-12-07' });
  expect(p.system + p.prompt).toContain(nameRule('Hamid'));
});
