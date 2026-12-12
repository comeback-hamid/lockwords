import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { expect, test } from 'vitest';

import { ENGLISH_SCRIPT } from '../../src/kai/script.js';
import { buildKaiPrompt, type KaiContext } from '../../src/llm/kai-chat.js';

// b20-practice-tab-names (Hamid, 2026-12-12): the app's tab "Review" is now called "Practice". Kai must never send
// learners to "Review" any more, in its fixed lines, its options or what the model is told.
const REVIEW = /\bReview\b/;
const ctx: KaiContext = { name: 'Maya', learningLanguage: 'Spanish', nativeLanguage: 'English', cefr: 'A2', knownWords: 800, goal: 'travel', goalOther: null, interests: [], notes: [], history: [], words: { total: 5, reviewedLastDay: 5, dueNow: 3, sample: [] }, opening: false, firstVisit: false, userText: 'hola', tab: { manyWords: true } };
// Code lines only: comments may still say how things were.
const codeOf = (path: string) =>
  readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .map((line) => line.replace(/\s\/\/ .*$/, ''))
    .join('\n');

test('no fixed Kai line or option says "Review"; the practice option is "Practice now"', () => {
  for (const [key, line] of Object.entries(ENGLISH_SCRIPT)) expect(`${key}: ${line}`).not.toMatch(REVIEW);
  expect(ENGLISH_SCRIPT.tabPracticeNow).toBe('Practice now');
  expect(ENGLISH_SCRIPT).not.toHaveProperty('tabPractice'); // a new key: kept translations of the old line are not used
});

test('the model is told the tab is called Practice', () => {
  const { system } = buildKaiPrompt(ctx);
  expect(system).not.toMatch(REVIEW);
  expect(system).toMatch(/Practice tab/);
});

test('the deck-ready lines and the stand-in replies say Practice, never Review', () => {
  expect(codeOf('../../src/kai/abilities/decks.ts')).not.toMatch(REVIEW);
  expect(codeOf('../../src/llm/kai-chat.ts')).not.toMatch(REVIEW);
});
