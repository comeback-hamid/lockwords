import { expect, test } from 'vitest';

import { isSentenceTry } from '../../src/kai/sentence-try.js';
import { OPENER_TIMEOUT_MS, claudeOpenerWriter } from '../../src/llm/kai-opener.js';

// The Kai chat test of 2026-12-07 (docs/v2/kai-chat-review-2026-12-07.md): after Kai asked for a sentence, "hi again"
// the next day, "cool, thanks" and «بعدا» were judged as the sentence. Only a real try is judged now.

test('a text with the word, or a form of it, is a try', () => {
  expect(isSentenceTry('Gracias, amigo.', 'gracias')).toBe(true);
  expect(isSentenceTry('Quiero agua', 'el agua')).toBe(true);
  expect(isSentenceTry('I borrowed it', 'borrow')).toBe(true);
  expect(isSentenceTry('Er beschwert sich', 'sich beschweren')).toBe(true);
  expect(isSentenceTry('ذهبت إلى السوق', 'سوق')).toBe(true);
  expect(isSentenceTry('Mitigates risk.', 'mitigate')).toBe(true);
});

test('three words or more in the script of the word is a try, even without the word', () => {
  expect(isSentenceTry('I like tea', 'mitigate')).toBe(true);
  expect(isSentenceTry('دیشب خیلی خسته بودم', 'تعارف')).toBe(true);
  expect(isSentenceTry('我今天很累了', '累')).toBe(true);
});

test('greetings, thanks, "later", emoji and text in another script are not a try', () => {
  expect(isSentenceTry('hi again', 'albeit')).toBe(false);
  expect(isSentenceTry('cool, thanks', 'mitigate')).toBe(false);
  expect(isSentenceTry('بعدا', 'comer')).toBe(false);
  expect(isSentenceTry('الان نه، بعدا', 'gracias')).toBe(false);
  expect(isSentenceTry('مامان بعد از کار خسته است', 'tired')).toBe(false);
  expect(isSentenceTry('👍', 'tired')).toBe(false);
  expect(isSentenceTry('  ', 'tired')).toBe(false);
  expect(isSentenceTry('ok', 'sich beschweren')).toBe(false);
});

test('the opener has room to think: 800 tokens cut 9 of 21 fun facts off', async () => {
  let body: { max_tokens?: number } = {};
  const fetchFn = (async (_url: string, init: RequestInit) => {
    body = JSON.parse(String(init.body));
    return new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"lines":[{"text":"Hi","translation":"Hola"}],"choices":[]}' }] }));
  }) as unknown as typeof fetch;
  await claudeOpenerWriter('key', fetchFn).write({ kind: 'fun_fact', learningLanguage: 'English', nativeLanguage: 'Persian', cefr: 'C1', name: null, word: { word: 'albeit', translation: 'هرچند', example: 'It worked, **albeit** slowly.' } });
  expect(body.max_tokens).toBeGreaterThanOrEqual(2000);
  // A fun fact with room to think took up to 7.6 s in 21 real calls: 8 s was too tight.
  expect(OPENER_TIMEOUT_MS).toBeGreaterThanOrEqual(12_000);
});
