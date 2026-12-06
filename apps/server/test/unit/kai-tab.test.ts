import { expect, test } from 'vitest';

import { tabAbility } from '../../src/kai/abilities/tab.js';
import { KaiAnswerSchema, buildKaiPrompt, type KaiContext } from '../../src/llm/kai-chat.js';
import { OpenerSchema, openerPrompt } from '../../src/llm/kai-opener.js';

// Round 5, the Kai tab: the prompt parts and the answer shapes (docs/v2/contract.md 13).
const ctx: KaiContext = { name: 'Maya', learningLanguage: 'English', nativeLanguage: 'Spanish', cefr: 'A2', knownWords: 1800, goal: 'travel', goalOther: null, interests: [], notes: [], history: [], words: { total: 5, reviewedLastDay: 5, dueNow: 0, sample: [] }, opening: false, firstVisit: false, userText: 'hi' };

test('the tab rules are in the prompt only for a tab turn', () => {
  expect(buildKaiPrompt(ctx).system).not.toContain('The Kai tab:');
  const tab = buildKaiPrompt({ ...ctx, tab: { opener: { kind: 'quiz', word: 'bill', answer: 'cuenta' } } });
  expect(tab.system).toContain('The Kai tab:');
  expect(tab.user).toContain('the right meaning is "cuenta"');
  expect(buildKaiPrompt({ ...ctx, tab: { asked: 'add_word' } }).user).toContain('Give a word card');
});

test('`sentence` on Kai\'s answer is a short word or nothing; a bad one never fails the lines', () => {
  const lines = [{ text: 'Hi', translation: 'Hola' }];
  expect(KaiAnswerSchema.parse({ lines, sentence: '**bill**' }).sentence).toBe('bill');
  expect(KaiAnswerSchema.parse({ lines, sentence: 3 }).sentence).toBeUndefined();
  expect(KaiAnswerSchema.parse({ lines, sentence: 'x'.repeat(80) }).sentence).toBeUndefined();
  expect(tabAbility.facts({ ...ctx })).toEqual([]);
});

test('the opener prompt gives the server numbers for praise and no buttons for a quiz', () => {
  const praise = openerPrompt({ kind: 'praise', learningLanguage: 'English', nativeLanguage: 'Spanish', cefr: 'A2', name: 'Maya', praise: { learned: 12, weeks: 2, words: ['bill', 'tip'] } });
  expect(praise.prompt).toContain('12 words learned in 2 weeks');
  expect(openerPrompt({ kind: 'quiz', learningLanguage: 'English', nativeLanguage: 'Spanish', cefr: null, name: null, word: { word: 'bill', translation: 'cuenta', example: 'The bill.' } }).prompt).toContain('NO buttons');
  expect(OpenerSchema.safeParse({ lines: [] }).success).toBe(false);
  expect(OpenerSchema.parse({ lines: [{ text: 'Hi', translation: 'Hola' }] }).choices).toEqual([]);
});
