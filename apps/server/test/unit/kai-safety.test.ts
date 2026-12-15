import { describe, expect, test } from 'vitest';

import { ONBOARDING_SYSTEM } from '../../src/kai/onboarding.js';
import { buildKaiPrompt, type KaiContext } from '../../src/llm/kai-chat.js';
import { SAFE_KAI } from '../../src/llm/kai-voice.js';
import { DECK_SYSTEM } from '../../src/llm/make-deck.js';

// Before the first App Store review (Hamid, 2026-12-15): Kai answers whatever a learner types, in an app rated 4+.
const ctx: KaiContext = { name: 'Maya', learningLanguage: 'Spanish', nativeLanguage: 'English', cefr: 'A1', knownWords: 150, goal: 'travel', goalOther: null, interests: [], notes: [], history: [], words: { total: 0, reviewedLastDay: 0, dueNow: 0, sample: [] }, opening: false, firstVisit: false, userText: 'hi' };

describe('what Kai never writes', () => {
  test('the Kai chat and the onboarding chat have the safety rules, at every level', () => {
    for (const cefr of ['A0', 'A1', 'B1', 'C2', null]) expect(buildKaiPrompt({ ...ctx, cefr }).system).toContain(SAFE_KAI);
    expect(ONBOARDING_SYSTEM).toContain(SAFE_KAI);
  });
  test('a learner in danger is sent to people who can help', () => {
    expect(SAFE_KAI).toMatch(/local emergency number/);
  });
  test("a learner's own deck stays clean too", () => {
    expect(DECK_SYSTEM).toMatch(/sexual, hateful, insulting/);
  });
});
