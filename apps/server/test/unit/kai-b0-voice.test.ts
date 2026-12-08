import { expect, test } from 'vitest';

import { buildKaiPrompt, type KaiContext } from '../../src/llm/kai-chat.js';

// V3 batch 0 (Hamid, 2026-12-08, G26): Kai's talk is natural and engaging. The prompt asks for short warm lines, one
// question at a time, no lists, and no hello in the middle of a talk.
const ctx = (over: Partial<KaiContext> = {}): KaiContext => ({
  name: 'Hamid', learningLanguage: 'Persian', nativeLanguage: 'English', cefr: 'A1', knownWords: 100, goal: 'family_friends', goalOther: null, interests: [], notes: [],
  history: [{ from: 'user', text: 'What is hamsar?' }, { from: 'kai', text: 'It means husband or wife.' }], words: { total: 10, reviewedLastDay: 10, dueNow: 0, sample: [] },
  opening: false, firstVisit: false, userText: 'Nice!', tab: {}, ...over,
});

test('the voice: a friend texting, one question at most, no lists', () => {
  const { system } = buildKaiPrompt(ctx());
  expect(system).toMatch(/at most one question/i);
  expect(system).toMatch(/no lists/i);
  expect(system).toMatch(/react to what the learner just said/i);
});

test('in the middle of a talk Kai does not say hello again', () => {
  expect(buildKaiPrompt(ctx()).system).toMatch(/never say hello again/i);
});

test('emojis: at most one per line, not in every line', () => {
  const { system } = buildKaiPrompt(ctx());
  expect(system).not.toMatch(/emoji in most lines/);
  expect(system).toMatch(/at most one emoji/i);
});
