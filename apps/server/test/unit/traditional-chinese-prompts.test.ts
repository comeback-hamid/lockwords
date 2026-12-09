import { expect, test } from 'vitest';

import { claudeScriptTranslator, claudeUseItJudge } from '../../src/llm/claude.js';
import { openerPrompt } from '../../src/llm/kai-opener.js';
import { deckPrompt, inFull, languageName, promptLanguage, type DeckInput } from '../../src/llm/make-deck.js';
import { kaiLanguageName } from '../../src/kai/chat.js';

// 2026-12-09: a learner whose own language is Traditional Chinese keeps the name "Traditional Chinese" in the profile
// (the language check of #322 answers it for 繁體中文, zh-TW and so on, and the app saves a typed language by its name).
// Every prompt must name it in full, never plain "Chinese": the model then writes meanings, translations and Kai's
// lines in Traditional Chinese.
const NAME = 'Traditional Chinese (zh-Hant, as used in Taiwan/Hong Kong)';

test('the name of a language in a prompt: Traditional Chinese in full, every other language as before', () => {
  for (const saved of ['Traditional Chinese', ' traditional chinese ', 'Chinese (Traditional)', 'zh-Hant', 'zh-TW', 'zh_HK', '繁體中文', NAME]) expect([saved, promptLanguage(saved)]).toEqual([saved, NAME]);
  expect(promptLanguage('zh')).toBe('Chinese'); // the listed Chinese: the server cannot tell which writing (see the PR)
  expect(inFull('Chinese')).toBe('Chinese');
  expect(inFull('Persian')).toBe('Persian'); // a name stays as it was given
  for (const saved of ['Traditional Chinese', 'zh-Hant', '繁體中文', NAME]) expect(inFull(saved)).toBe(NAME);
  expect(promptLanguage('es')).toBe('Spanish');
  expect(promptLanguage('')).toBe('');
  for (const saved of ['es', 'zh', 'Chinese', 'Swedish', 'fa', 'Klingon']) expect(promptLanguage(saved)).toBe(languageName(saved));
});

test('the name shown to the learner stays short', () => {
  expect(languageName('Traditional Chinese')).toBe('Traditional Chinese');
});

const deck: DeckInput = { topic: 'Ordering food', learningLanguage: 'en', nativeLanguage: 'Traditional Chinese', cefr: 'A2', level: 'beginner', knownWords: 600, goal: 'travel', goalOther: null, interests: [] };

test('the deck prompt names it in full', () => {
  expect(deckPrompt(deck)).toContain(`Native language: ${NAME}`);
  expect(deckPrompt({ ...deck, nativeLanguage: 'zh' })).toContain('Native language: Chinese');
  expect(deckPrompt({ ...deck, nativeLanguage: 'zh' })).not.toContain('Traditional');
});

test("Kai's opener names it in full", () => {
  const { system } = openerPrompt({ kind: 'fun_fact', learningLanguage: 'English', nativeLanguage: 'Traditional Chinese', cefr: 'A2', name: null, word: { word: 'tip', translation: '小費', example: 'Leave a tip.' } });
  expect(system).toContain(`The learner speaks ${NAME} and is learning English`);
  expect(system).toContain(`"translation" in ${NAME}`);
});

test("Kai's chat is told the full name", () => {
  expect(kaiLanguageName('Traditional Chinese')).toBe(NAME);
  expect(kaiLanguageName('es')).toBe('Spanish');
  expect(kaiLanguageName('Swedish')).toBe('Swedish');
});

type Call = { body: { messages: { content: string }[]; system?: string } };
const fakeFetch = (text: string, calls: Call[]) =>
  (async (_url: string, init: RequestInit) => {
    calls.push({ body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ content: [{ type: 'text', text }], stop_reason: 'end_turn' }));
  }) as unknown as typeof fetch;
const sent = (calls: Call[]) => JSON.stringify(calls.map((c) => c.body));

test('sentence feedback names it in full', async () => {
  const calls: Call[] = [];
  await claudeUseItJudge('k', fakeFetch('{"good": true, "feedback": "好！", "corrected": null}', calls))
    .check({ word: 'tip', translation: '小費', sentence: 'I left a tip.', learningLanguage: 'English', nativeLanguage: 'Traditional Chinese' })
    .catch(() => undefined);
  expect(sent(calls)).toContain(`A learner who speaks ${NAME} is learning English`);
});

test("Kai's script is translated into it by its full name", async () => {
  const calls: Call[] = [];
  await claudeScriptTranslator('k', fakeFetch('{"askName": "x"}', calls)).translate('Traditional Chinese', { askName: 'What’s your name?' }).catch(() => undefined);
  expect(sent(calls)).toContain(`into ${NAME}`);
});
