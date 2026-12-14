import { OpenAPIHono } from '@hono/zod-openapi';
import { expect, test } from 'vitest';

import { learnedChoices, learnedLines, linesInLearned, writtenIn } from '../../src/kai/one-language.js';
import { ENGLISH_SCRIPT } from '../../src/kai/script.js';
import { buildKaiPrompt, KaiAnswerSchema, type KaiContext } from '../../src/llm/kai-chat.js';
import { openerPrompt } from '../../src/llm/kai-opener.js';
import { levelVoice } from '../../src/llm/kai-voice.js';
import { kaiRoutes } from '../../src/routes/kai.js';

// Hamid, 2026-12-14 (TestFlight build 25, a Persian speaker learning English at a low level, the chat about "three").
// One language per bubble: with the translation switch on a Kai bubble shows its translation, off it shows Kai's line.
// Bug A: a tap option that was a sentence to say ("I have three bags.") showed, and was sent, in Persian.
// Bug B: with the switch off Kai still spoke Persian, because a total beginner's prompt told Kai to write lines in
// the learner's own language ("its translation is the same text"), and the app shows such a line as it is.
// The rule: the switch wins. Kai's line is always in the learned language; its translation is in the learner's own.

const ctx = (over: Partial<KaiContext> = {}): KaiContext => ({
  name: 'Hamid', learningLanguage: 'English', nativeLanguage: 'Persian', cefr: 'A0', knownWords: 0, goal: 'travel', goalOther: null, interests: [], notes: [], history: [],
  words: { total: 5, reviewedLastDay: 5, dueNow: 0, sample: [{ word: 'three', translation: 'سه' }] }, opening: false, firstVisit: false, userText: 'با «three» یه جمله بساز', tab: { card: { word: 'three', translation: 'سه' } }, ...over,
});
const EN = { learning: 'en', own: 'fa' };

// The real chat. Kai's answers as the model wrote them for an A0 learner.
const SENTENCE = { text: 'I have **three** bags. 💼', translation: 'من three چمدان دارم.' };
const OWN_1 = 'حمید، این جمله یعنی «من سه چمدان دارم». حالا تو یه جمله با three بنویس. مثلاً چند تا چمدان داری؟';
const OWN_2 = 'جمله‌ات به فارسی درست بود. حالا همین را با three به انگلیسی بنویس. مثلاً: I have three …';

// ---- Bug B: what Kai is asked ----
test('B: no level is told to write a line in the learner’s own language, a total beginner too', () => {
  for (const cefr of ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', null]) {
    const voice = levelVoice(cefr, 'English', 'Persian').join('\n');
    expect(voice).not.toMatch(/in Persian, in a separate line/);
    expect(voice).not.toMatch(/answer in Persian/);
    const { system } = buildKaiPrompt(ctx({ cefr }));
    expect(system).toContain('Every line\'s "text" is in English, always');
    expect(system).not.toContain('When you write a line in Persian, its "translation" is the same text');
    expect(system).not.toContain('Switch to Persian only when the learner asks you to');
  }
  // A total beginner: very simple learned-language words; the meaning is in the translation.
  const a0 = levelVoice('A0', 'English', 'Persian').join('\n');
  expect(a0).toContain('total beginner (A0)');
  expect(a0).toMatch(/6 words at most/);
  expect(a0).toMatch(/translation/);
});

test('B: a learner who asks Kai to speak their language is shown the translation switch; Kai’s lines stay in the learned language', () => {
  const { system } = buildKaiPrompt(ctx({ userText: 'فارسی حرف بزن' }));
  expect(system).toMatch(/asks you to speak Persian/);
  expect(system).toMatch(/translation button at the top of the chat/);
});

test('B: the daily opener is told the same', () => {
  const p = openerPrompt({ kind: 'fun_fact', learningLanguage: 'English', nativeLanguage: 'Persian', cefr: 'A0', name: null, word: { word: 'three', translation: 'سه', example: 'I have three bags.' } });
  expect(p.system).not.toMatch(/in Persian, in a separate line/);
  expect(p.system).toMatch(/Every line's "text" is in English/);
});

// ---- Bug B: the guard in code ----
test('which language a text is written in, by its letters', () => {
  expect(writtenIn(SENTENCE.text, EN)).toBe('learned');
  expect(writtenIn(OWN_1, EN)).toBe('own');
  expect(writtenIn(OWN_2, EN)).toBe('own'); // English words inside a Persian line do not turn it around
  expect(writtenIn('Hi سارا! How are you?', EN)).toBe('learned');
  expect(writtenIn('👍 3', EN)).toBe('unknown');
  // Two languages with the same letters cannot be told apart: nothing is guessed.
  expect(writtenIn('Hola, ¿qué tal?', { learning: 'en', own: 'es' })).toBe('unknown');
  expect(writtenIn('whatever', { learning: 'Klingon', own: 'fa' })).toBe('unknown');
});

test('B: a line Kai wrote in the learner’s own language is not shown as its own bubble', () => {
  const first = learnedLines([SENTENCE, { text: OWN_1, translation: OWN_1 }], EN);
  expect(first).toEqual([SENTENCE]);
  // The second answer of the chat: the learned-language line stays, the Persian one goes.
  const nice = { text: 'Nice try, Hamid! 😊 Say it in English: **I have three bags.**', translation: 'آفرین حمید! به انگلیسی بگو: I have three bags.' };
  expect(learnedLines([nice, { text: OWN_2, translation: OWN_2 }], EN)).toEqual([nice]);
});

test('B: a line with the two sides the wrong way round is turned back', () => {
  expect(learnedLines([{ text: 'حالا تو یه جمله بنویس.', translation: 'Now you write **a sentence**.' }], EN)).toEqual([{ text: 'Now you write **a sentence**.', translation: 'حالا تو یه جمله بنویس.' }]);
});

test('B: an answer with no line in the learned language is asked for again; if it comes back the same it is kept, never lost', () => {
  const own = [{ text: OWN_1, translation: OWN_1 }];
  expect(linesInLearned(own, EN)).toBe(false);
  expect(linesInLearned([SENTENCE, ...own], EN)).toBe(true);
  expect(learnedLines(own, EN)).toEqual(own);
  // Same letters, or a language we do not know: nothing is dropped.
  expect(learnedLines(own, { learning: 'en', own: 'es' })).toEqual(own);
});

// ---- Bug A: the options ----
const choice = (text: string, translation: string | null) => ({ text, translation, action: null });

test('A: an option that is the sentence Kai just said is a sentence to say: it is never given a translated label', () => {
  const out = learnedChoices([choice('I have three bags.', 'من سه چمدان دارم.'), choice('Show me an example', 'یه مثال نشونم بده')], { ...EN, lines: [SENTENCE.text], words: ['three'] });
  expect(out).toEqual([choice('I have three bags.', null), choice('Show me an example', 'یه مثال نشونم بده')]);
});

test('A: an option that is a sentence with the taught word stays in the learned language, also when Kai did not say it', () => {
  const out = learnedChoices([choice('I see three cats.', 'من سه گربه می‌بینم.')], { ...EN, lines: ['Now you! ✍️'], words: ['three'] });
  expect(out).toEqual([choice('I see three cats.', null)]);
});

test('A: a command follows the switch, and keeps the taught word in the learned language', () => {
  const kept = choice('Make a sentence with three', 'با three یه جمله بساز');
  const skip = choice('Skip this word', 'از این کلمه بگذر');
  expect(learnedChoices([kept, skip], { ...EN, lines: [SENTENCE.text], words: ['three'] })).toEqual([kept, skip]);
  // The translation lost the word: the option shows as Kai wrote it.
  expect(learnedChoices([choice('More examples of three', 'چند مثال دیگه از سه')], { ...EN, lines: [], words: ['three'] })).toEqual([choice('More examples of three', null)]);
});

test('A and B: an option written in the learner’s own language is never offered', () => {
  // Kai put the Persian sentence in "options" itself.
  expect(learnedChoices([choice('من سه چمدان دارم.', null), choice('Skip this word', null)], { ...EN, lines: [], words: ['three'] })).toEqual([choice('Skip this word', null)]);
  // The two sides the wrong way round: turned back, and a sentence to say keeps no translation.
  expect(learnedChoices([choice('یه مثال نشونم بده', 'Show me an example')], { ...EN, lines: [], words: [] })).toEqual([choice('Show me an example', 'یه مثال نشونم بده')]);
});

test('A: Kai marks an option to say by repeating it (or null) in "optionTranslations"; one bad entry does not lose the others', () => {
  const a = KaiAnswerSchema.parse({ lines: [SENTENCE], options: ['I have three bags.', 'Skip this word'], optionTranslations: [null, 'از این کلمه بگذر'] });
  expect(a.optionTranslations).toEqual(['', 'از این کلمه بگذر']);
  const { system } = buildKaiPrompt(ctx());
  expect(system).toMatch(/An option that is itself English to say or write/);
  expect(system).toMatch(/never translated/);
});

test('A: Kai never takes a sentence in the learner’s own language as the sentence it asked for', () => {
  const { system, user } = buildKaiPrompt(ctx({ userText: 'من سه چمدان دارم.', tab: { sentenceAsk: { word: 'three' } } }));
  expect(system).toMatch(/Never praise or accept a sentence written in Persian as a made sentence/);
  expect(user).toContain('You asked the learner to write one sentence with "three"');
});

// ---- The app's own lines ----
test('the three things the Kai button on a card offers are in Kai’s script, so the app can say them in both languages', () => {
  expect(ENGLISH_SCRIPT.tabWordSentence).toBe('Make a sentence with “{word}”');
  expect(ENGLISH_SCRIPT.tabWordExamples).toBe('More examples of “{word}”');
  expect(ENGLISH_SCRIPT.tabWordQuestion).toBe('I have a question about “{word}”');
});

// Cause 2 of bug B: the Kai tab's own line about a card's word, and its three options, were app texts. They showed in
// the app's language (Persian) with the switch off.
test('GET /v1/kai/tab-script: the Kai tab’s own lines in the learned language, each with the learner’s own language', async () => {
  const app = (learningLanguage: string, nativeLanguage: string) =>
    new OpenAPIHono<{ Variables: { user: { id: string } } }>().use('*', async (c, next) => (c.set('user', { id: 'u1' }), next())).route('/v1', kaiRoutes({ chatLanguages: async () => ({ learningLanguage, nativeLanguage }) }));
  const { lines } = (await (await app('en', 'fa').request('/v1/kai/tab-script')).json()) as { lines: Record<string, { text: string; translation?: string }> };
  expect(Object.keys(lines).sort()).toEqual(['tabAboutWord', 'tabAskDeck', 'tabAskWord', 'tabWordExamples', 'tabWordQuestion', 'tabWordSentence']);
  expect(lines.tabAboutWord!.text).toBe('Let’s look at **{word}**. What do you want to do with it?');
  expect(lines.tabWordSentence).toEqual({ text: 'Make a sentence with “{word}”', translation: 'با «{word}» یه جمله بساز' });
  for (const line of Object.values(lines)) {
    expect(writtenIn(line.text, EN)).toBe('learned');
    expect(writtenIn(line.translation!, EN)).toBe('own');
    expect(line.translation).not.toContain('**');
  }
  // The same language on both sides: no translation.
  const same = (await (await app('en', 'en').request('/v1/kai/tab-script')).json()) as { lines: typeof lines };
  expect(same.lines.tabAskDeck).toEqual({ text: ENGLISH_SCRIPT.tabAskDeck });
});
