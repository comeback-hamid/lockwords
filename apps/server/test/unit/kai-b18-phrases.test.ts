import { expect, test } from 'vitest';

import { fixtureSeveralAnswer, MAX_WORDS, severalAsked, wordPromptPart } from '../../src/kai/abilities/words.js';
import { buildKaiPrompt, fixtureKaiChat, KaiAnswerSchema, type KaiContext } from '../../src/llm/kai-chat.js';

// Build 18, item 125 (Hamid, 2026-12-09, photo 2): in the Kai tab a Persian request for "four phrases" was misread.
// Kai first asked "I can give you a few natural ways. Want that?", then put four phrases in one bubble with slashes.
// The cause was the prompt: several words were allowed only for words the learner NAMED ("never add words they did
// not name"), one card per answer otherwise, and no lists. A request for N phrases had no shape to go in.
const FOUR_PHRASES = 'چهار تا عبارت بگو که نشون بده به انگلیسی من بگم اصلاً حالم خوش نیست، چطوری بگم.'; // Hamid's own message
const ctx = (over: Partial<KaiContext> = {}): KaiContext => ({ name: 'Hamid', learningLanguage: 'English', nativeLanguage: 'Persian', cefr: 'B2', knownWords: 4000, goal: 'work', goalOther: null, interests: [], notes: [], history: [], words: { total: 5, reviewedLastDay: 5, dueNow: 0, sample: [] }, opening: false, firstVisit: false, userText: FOUR_PHRASES, tab: { manyWords: true }, ...over });

test('Kai is told: a request for several phrases gets that many cards at once, in "words"', () => {
  const rules = wordPromptPart('English', 'Persian', true).join('\n');
  expect(rules).toMatch(/asks for several words or phrases/);
  expect(rules).toMatch(/exactly as many as they asked for/);
  expect(rules).toContain(`at most ${MAX_WORDS}`);
  expect(rules).toMatch(/Never ask first/);
  expect(rules).toMatch(/never put several phrases in one line/i);
  // The old rule forbade it: words they did not name could never be in "words".
  expect(rules).not.toMatch(/Never use "words" for one word, and never add words they did not name\./);
  expect(rules).toMatch(/When they named the words themselves, never add words they did not name/);
});

test('Kai is told: a phrase, an expression or an idiom is a word card, and a request in the learner\'s own language is read by its meaning', () => {
  for (const many of [true, false]) {
    const rules = wordPromptPart('English', 'Persian', many).join('\n');
    expect(rules).toMatch(/A phrase, an expression, an idiom or a short everyday sentence is a word card like any single word/);
    expect(rules).toMatch(/may ask in Persian/);
    expect(rules).toMatch(/never a request for a deck/);
  }
  // An app that shows one card only: the best phrase as the card, and the others on request.
  expect(wordPromptPart('English', 'Persian', false).join('\n')).toMatch(/several words or phrases.*give the best one as the card/);
  const system = buildKaiPrompt(ctx()).system;
  expect(system).toMatch(/asks for several words or phrases/);
  expect(buildKaiPrompt(ctx()).user).toContain(FOUR_PHRASES);
});

test('the number in a request is read, in English and in Persian, in words or digits', () => {
  expect(severalAsked(FOUR_PHRASES)).toBe(4);
  expect(severalAsked('سه تا اصطلاح درباره پول بگو')).toBe(3);
  expect(severalAsked('۵ جمله برای تشکر کردن')).toBe(5);
  expect(severalAsked('Give me four phrases to say I feel sick')).toBe(4);
  expect(severalAsked('3 ways to say thank you')).toBe(3);
  expect(severalAsked('two idioms about money please')).toBe(2);
  expect(severalAsked('some expressions for being tired')).toBe(3); // no number: three
  expect(severalAsked('40 phrases about food')).toBe(MAX_WORDS);
  expect(severalAsked('How do I say umbrella?')).toBeNull();
  expect(severalAsked('I have four brothers')).toBeNull();
  expect(severalAsked('one phrase for hello')).toBeNull(); // one: the usual single card
});

test('the stand-in answers "four phrases" with four cards the first time, each a phrase of its own', async () => {
  const answer = KaiAnswerSchema.parse(await fixtureKaiChat.answer(ctx()));
  expect(answer.words).toHaveLength(4);
  expect(answer.word).toBeUndefined();
  expect(new Set(answer.words!.map((w) => w.word)).size).toBe(4);
  for (const w of answer.words!) expect(w.word).toMatch(/\s/); // more than one word: a phrase is a valid card
  expect(answer.lines.map((l) => l.text).join(' ')).not.toMatch(/ \/ /); // never "a / b / c" in a bubble
  expect(answer.lines.at(-1)!.text).not.toMatch(/\?$/); // given at once, not asked first
  // An app that cannot show a table gets no list from the stand-in.
  expect(fixtureSeveralAnswer('one phrase for hello')).toBeNull();
  expect(((await fixtureKaiChat.answer(ctx({ tab: {} }))) as { words?: unknown }).words).toBeUndefined();
});
