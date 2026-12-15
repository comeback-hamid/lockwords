import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

import { addButtonLabel, ADD_BUTTON, fixAddButton } from '../../src/kai/add-button.js';
import { wordInHistory } from '../../src/kai/abilities/words.js';
import { kaiTurn, type KaiMessage, type KaiStore, type KaiTurnToSave, type TabTurn } from '../../src/kai/chat.js';
import { keepSentences, translationsWithSentences } from '../../src/kai/example-line.js';
import { labelledChoices } from '../../src/kai/one-language.js';
import { endOptions } from '../../src/kai/options.js';
import { buildKaiPrompt, KaiAnswerSchema, type KaiContext } from '../../src/llm/kai-chat.js';
import { UseItSchema } from '../../src/llm/use-it.js';

// Hamid, 2026-12-15 (his iPhone, app in Persian, translation switch on, the chat about "a bug"):
// 1. two of three options were English, 2. the example was only a Persian sentence, 3. Kai said to tap
// "+ Add to my words" (in English) right after the word was added, 5. a caterpillar for a software bug.

const choice = (text: string, translation: string | null) => ({ text, translation, action: null });
const FA = { learning: 'en', own: 'fa' };
const ES = { learning: 'en', own: 'es' };

// ---- 1. The options ----
const known = (text: string) => ({ 'use it in a sentence': 'باهاش یه جمله بسازم', 'another way to say it': 'یه جور دیگه بگو' })[text.toLowerCase()] ?? null;

test('an option Kai only copied into "optionTranslations" gets the app’s own translation, or is not offered', () => {
  const given = [choice('Another example', 'یک مثال دیگر'), choice('Use it in a sentence', 'Use it in a sentence'), choice('Another way to say it', 'Another way to say it'), choice('Tell me about bugs at work', 'Tell me about bugs at work')];
  const about = { ...FA, lines: ['I found **a bug** in the code.'], words: ['a bug'], known };
  expect(labelledChoices(given, about)).toEqual([given[0], choice('Use it in a sentence', 'باهاش یه جمله بسازم'), choice('Another way to say it', 'یه جور دیگه بگو')]);
  // Spanish has the same letters as English: the copy is found all the same.
  const es = labelledChoices([choice('Use it in a sentence', 'Use it in a sentence'), choice('Quiz me', 'Pregúntame')], { ...ES, lines: ['x'], words: [], known: () => null });
  expect(es).toEqual([choice('Quiz me', 'Pregúntame')]);
});

test('an option that is something to say stays in the learned language', () => {
  const about = { ...FA, lines: ['What bothers you at work?'], words: ['a bug'], known };
  // A sentence with the taught word, the word itself, and answers to Kai's question that Kai marked with null.
  const say = [choice('I found a bug.', null), choice('a bug', 'a bug'), choice('Long meetings', null)];
  expect(labelledChoices(say, about)).toEqual(say.map((c) => ({ ...c, translation: null })));
  // The same null with no question before it is a slip, not an answer.
  expect(labelledChoices([choice('Long meetings', null)], { ...about, lines: ['Nice work.'] })).toEqual([]);
});

test('one word that is the same in both languages is a translation, not a copy', () => {
  expect(labelledChoices([choice('Hotel', 'Hotel')], { ...ES, lines: ['Nice.'], words: [], known: () => null })).toEqual([choice('Hotel', null)]);
});

// Hamid, 2026-12-15: "When the translation is on, some things must not be translated. If the learner asks for an example
// with 'bug', the example must be completely in the target language, not only the word 'bug' in English. And when Kai
// asks the learner to make an example, and you show options to help them write it, those must not be translated."
test.each([
  ['a sentence start', 'Yesterday I found…', 'دیروز پیدا کردم…'],
  ['a sentence start with dots', 'I found a bug when...', 'وقتی یه باگ پیدا کردم که...'],
  ['the end of a sentence', '…in the login page.', '…توی صفحه ورود.'],
  ['a gap to fill', 'I found ____ in the code.', 'من ____ توی کد پیدا کردم.'],
  ['a model answer', 'There is a bug in my app.', 'توی برنامه‌ام یه باگ هست.'],
  ['a model answer with no full stop', 'I fixed a bug today', 'امروز یه باگ رو درست کردم'],
  ['the word itself', 'a bug', 'باگ'],
])('an option that helps the learner write is never translated: %s', (_kind, text, translation) => {
  const about = { ...FA, lines: ['Write one sentence with **a bug**.'], words: ['a bug'], asksSentence: true, known };
  expect(labelledChoices([choice(text, translation)], about)).toEqual([choice(text, null)]);
  // The same for a pair with the same letters.
  expect(labelledChoices([choice(text, 'algo en español')], { ...about, ...ES })).toEqual([choice(text, null)]);
});

test('an option Kai marked as "to say" stays; a command stays a command, also while Kai waits for a sentence', () => {
  const about = { ...FA, lines: ['Tell me about your day.'], words: ['a bug'], known };
  expect(labelledChoices([choice('My day was long', 'روزم طولانی بود')], { ...about, say: ['My day was long'] })).toEqual([choice('My day was long', null)]);
  const commands = [choice('Use it in a sentence', 'باهاش یه جمله بسازم'), choice('Another way to say it', 'یه جور دیگه بگو'), choice('Show me an example with a bug', 'یه مثال با a bug نشونم بده'), choice('Skip this word', 'این کلمه رو رد کن')];
  expect(labelledChoices(commands, { ...about, asksSentence: true, say: ['Use it in a sentence'] })).toEqual(commands);
  // "tell" with no translation is a slip, also after a question.
  expect(labelledChoices([choice('Give me a hint', null)], { ...about, lines: ['Ready?'], tell: ['Give me a hint'] })).toEqual([]);
});

test('an answer with no translations of its options at all keeps them', () => {
  const about = { ...FA, lines: ['Nice work.'], words: [], known };
  expect(labelledChoices([choice('Tell me about bugs at work', null)], { ...about, untranslated: true })).toEqual([choice('Tell me about bugs at work', null)]);
  expect(labelledChoices([choice('Tell me about bugs at work', null)], about)).toEqual([]);
});

// ---- 2. The example sentence ----
const FA_SENTENCE = 'من در کد یک a bug پیدا کردم.';
test.each([
  ['Kai marked it', { text: 'I found **a bug** in the code.', translation: FA_SENTENCE, example: 'I found a bug in the code.' }],
  ['Kai marked it, in a line with more', { text: 'Here: I found **a bug** in the code.', translation: `ببین: ${FA_SENTENCE}`, example: 'I found a bug in the code.' }],
  ['in quotes', { text: 'Try this: "I found **a bug** today."', translation: 'این رو ببین: امروز یه a bug پیدا کردم.' }],
  ['a gap to fill', { text: 'Fill the gap: I found ____ today.', translation: 'جای خالی: امروز ____ پیدا کردم.' }],
  ['a start to finish', { text: 'I found **a bug** when…', translation: 'وقتی a bug پیدا کردم که…' }],
])('an example is never translated, not even partly: %s', (_how, line) => {
  expect(keepSentences([line], { words: ['a bug'] })).toEqual([{ text: line.text, translation: line.text }]);
});

test('an example Kai did not mark: after a colon, and when the learner asked for one', () => {
  const intro = { text: 'Here is one for your work:', translation: 'این هم یکی برای کارت:' };
  const sentence = { text: 'She found **a bug** in the code.', translation: 'اون توی کد یه a bug پیدا کرد.' };
  const talk = { text: 'Sure, Hamid!', translation: 'حتماً، حمید!' };
  expect(keepSentences([intro, sentence], { words: ['a bug'] })).toEqual([intro, { ...sentence, translation: sentence.text }]);
  expect(keepSentences([talk, sentence], { words: ['a bug'], asked: true })).toEqual([talk, { ...sentence, translation: sentence.text }]);
  // Kai's talk about the word is still translated.
  const about = { text: 'Here is an example with **a bug**.', translation: 'این هم یه مثال با a bug.' };
  const ask = { text: 'Can you use **a bug** in a sentence?', translation: 'می‌تونی a bug رو توی یه جمله به کار ببری؟' };
  expect(keepSentences([about, ask], { words: ['a bug'], asked: true })).toEqual([about, ask]);
});

test('Kai’s own talk is translated, and a translation that keeps the whole sentence is good', () => {
  const talk = { text: 'Nice! Say “thank you” more.', translation: 'آفرین!' };
  expect(keepSentences([talk], {})).toEqual([talk]);
  const there = { text: '"I found a bug today." means you saw a mistake.', translation: '«I found a bug today.» یعنی یه اشتباه دیدی.' };
  expect(keepSentences([there], {})).toEqual([there]);
  expect(keepSentences([{ ...talk, example: 'Something else here.' }], {})).toEqual([talk]);
});

test('Make a sentence and a question about a word: the same rule, also in a script with no spaces', () => {
  expect(translationsWithSentences(['Sure!', 'She found **a bug**.'], ['حتماً!', 'اون یه a bug پیدا کرد.'], ['She found a bug.'])).toEqual(['حتماً!', 'She found **a bug**.']);
  expect(translationsWithSentences(['昨日バグを見つけました。'], ['دیروز یه باگ پیدا کردم.'], ['昨日バグを見つけました。'])).toEqual(['昨日バグを見つけました。']);
});

// ---- 3. The add button ----
test('the button has the name the learner sees on it: the app’s texts', () => {
  const dir = new URL('../../../mobile/src/i18n/', import.meta.url);
  for (const [code, label] of Object.entries(ADD_BUTTON)) {
    const file = JSON.parse(readFileSync(new URL(code === 'en' ? 'en.json' : `locales/${code}.json`, dir), 'utf8')) as Record<string, string>;
    expect([code, label]).toEqual([code, file['kai.tab.addToMyWords']]);
  }
  const p = { learningLanguage: 'en', nativeLanguage: 'fa', level: 'some_basics' as const };
  expect(addButtonLabel({ ...p, appLanguage: 'native' })).toBe(ADD_BUTTON.fa);
  expect(addButtonLabel({ ...p, appLanguage: 'target' })).toBe(ADD_BUTTON.en);
  expect(addButtonLabel({ ...p, nativeLanguage: 'Klingon', appLanguage: 'native' })).toBe(ADD_BUTTON.en);
  expect(addButtonLabel({ ...p, nativeLanguage: 'Traditional Chinese', appLanguage: 'native' })).toBe(ADD_BUTTON['zh-Hant']);
});

test('Kai’s line about the button: gone when the word is theirs, else with the real name', () => {
  const sentence = { text: 'I found **a bug**.', translation: 'یه باگ پیدا کردم.' };
  const tap = { text: 'Tap **+ Add to my words** to keep it.', translation: 'برای نگه داشتن آن روی + Add to my words بزن.' };
  expect(fixAddButton([sentence, tap], ADD_BUTTON.fa!, false)).toEqual([sentence]);
  expect(fixAddButton([sentence, tap], ADD_BUTTON.fa!, true)).toEqual([sentence, { text: `Tap **+ ${ADD_BUTTON.fa}** to keep it.`, translation: `برای نگه داشتن آن روی + ${ADD_BUTTON.fa} بزن.` }]);
});

test('Kai is told which words of the chat the learner has already added', () => {
  const word = { word: 'a bug', translation: 'باگ', example: 'x', exampleTranslation: 'x' };
  expect(wordInHistory('Here', { ...word, added: true })).toBe('Here [word card: a bug = باگ, already in their words]');
  expect(wordInHistory('Here', word)).toBe('Here [word card: a bug = باگ]');
});

// ---- What Kai is asked ----
const ctx = (over: Partial<KaiContext> = {}): KaiContext => ({
  name: 'Hamid', learningLanguage: 'English', nativeLanguage: 'Persian', cefr: 'A2', knownWords: 900, goal: 'work', goalOther: null, interests: [], notes: [], history: [],
  words: { total: 5, reviewedLastDay: 5, dueNow: 0, sample: [] }, opening: false, firstVisit: false, userText: 'یک مثال نشانم بده', tab: { talk: true }, ...over,
});
test('the prompt: never a copied label, the example marked, the real button name, an emoji that fits the meaning', () => {
  const { system } = buildKaiPrompt(ctx({ addButton: { label: ADD_BUTTON.fa!, canAdd: true } }));
  expect(system).toMatch(/Never copy the English option/);
  expect(system).toContain('"example": string | null');
  expect(system).toContain(`+ ${ADD_BUTTON.fa}`);
  expect(system).not.toContain('+ Add to my words');
  expect(system).toMatch(/emoji must fit the meaning/);
  expect(buildKaiPrompt(ctx({ addButton: { label: ADD_BUTTON.fa!, canAdd: false } })).system).not.toContain(`+ ${ADD_BUTTON.fa}`);
});

// ---- The whole turn: the answer of the screenshot ----
test('the screenshot’s turn: the whole sentence in English, no add line, every option in Persian', async () => {
  const saved: KaiTurnToSave[] = [];
  const contexts: KaiContext[] = [];
  const card = { word: 'a bug', translation: 'باگ، خطا در برنامه', example: 'x', exampleTranslation: 'x', addTo: 'Random Words 1', added: true, already: false };
  const store = {
    messages: async () => [{ id: 'm1', from: 'kai', text: 'Want to add **a bug** to your words?', translation: null, options: [], opening: false, createdAt: new Date(), word: card } satisfies KaiMessage],
    lastOpeningAt: async () => null, userTurnsSince: async () => 0, notes: async () => [], setTranslation: async () => true,
    facts: async () => ({ name: 'حمید', translationOn: true, words: { total: 0, reviewedLastDay: 0, dueNow: 0, sample: [] } }),
    addTurn: async (_u: string, turn: KaiTurnToSave) => (saved.push(turn), { userMessage: null, messages: [] }),
  } as unknown as KaiStore;
  const profiles = { get: async () => ({ learningLanguage: 'en', nativeLanguage: 'fa', level: 'some_basics', knownWords: 900, cefr: 'A2', goal: 'work', goalOther: null, interests: [], appLanguage: 'native' }) } as never;
  const answer = {
    lines: [
      { text: 'Sure, Hamid! Here is an example with **a bug**.', translation: 'حتماً، حمید! این هم یک مثال با a bug.' },
      { text: 'I found **a bug** in the code.', translation: 'من در کد یک a bug پیدا کردم.', example: 'I found a bug in the code.' },
      { text: 'Tap **+ Add to my words** to keep it.', translation: 'برای نگه داشتن آن روی + Add to my words بزن.' },
    ],
    options: ['Another example', 'Use it in a sentence', 'Another way to say it'], optionTranslations: ['یک مثال دیگر', null, 'Another way to say it'],
  };
  expect(KaiAnswerSchema.parse(answer).lines[1]!.example).toBe('I found a bug in the code.');
  const tab = { context: { talk: true }, ending: (choices) => endOptions(choices, 'talk', 'mid').map((o) => ('key' in o ? choice(o.key, 'fa') : choice(o.text, o.translation))), owned: async () => null, cardOf: async () => null, addLine: (w) => ({ text: w, translation: w }), knownOption: known } satisfies TabTurn;
  await kaiTurn({ kai: store, profiles, kaiChat: { answer: async (c) => (contexts.push(c), answer) } }, 'u1', 'یک مثال نشانم بده', new Date(), { tab });
  expect(contexts[0]!.addButton).toEqual({ label: ADD_BUTTON.fa, canAdd: false });
  expect(contexts[0]!.history[0]!.text).toContain('already in their words');
  expect(saved[0]!.kai).toHaveLength(2);
  expect(saved[0]!.kai[1]!.translation).toBe('I found **a bug** in the code.');
  expect(saved[0]!.kai[0]!.translation).toContain('حتماً'); // Kai's talk is translated
  expect(saved[0]!.choices!.map((c) => c.translation)).toEqual(['یک مثال دیگر', 'باهاش یه جمله بسازم', 'یه جور دیگه بگو']);
});

// ---- 6. No stars on a button ----
// Seen with the real model on 2026-12-15: the option "The **bug** is in my ...". A button shows its text as it is.
test('an option and a follow-up question never have the ** marks, in both languages', () => {
  const a = KaiAnswerSchema.parse({ lines: [{ text: 'Use **a bug**.', translation: 'از a bug استفاده کن.' }], options: ['The **bug** is in my ...', '**Quiz me**'], optionTranslations: [null, '**امتحانم کن**'] });
  expect(a.options).toEqual(['The bug is in my ...', 'Quiz me']);
  expect(a.optionTranslations).toEqual(['', 'امتحانم کن']);
  expect(a.lines[0]!.text).toBe('Use **a bug**.'); // a bubble keeps them: the app draws them bold
  const v = UseItSchema.parse({ good: true, lines: ['Great!'], followUp: 'Why “**a**”?', followUpTranslation: 'چرا **a**؟' });
  expect([v.followUp, v.followUpTranslation]).toEqual(['Why “a”?', 'چرا a؟']);
  expect(UseItSchema.parse({ good: true, lines: ['Great!'] }).followUp ?? null).toBeNull();
});
