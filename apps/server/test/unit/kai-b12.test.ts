import { expect, test } from 'vitest';

import { teachAbility, teachNow } from '../../src/kai/abilities/teach.js';
import { KaiWordsSchema, MAX_WORDS, wordInHistory } from '../../src/kai/abilities/words.js';
import { memoryLines, type KaiMemory } from '../../src/kai/memory.js';
import { ENGLISH_SCRIPT } from '../../src/kai/script.js';
import { dueTeach, mayTeach, NOTHING_TAUGHT, TEACH_AGAIN_DAYS, TEACH_GAP_DAYS, TEACH_TIMES, teachOf, type TeachState } from '../../src/kai/teach.js';
import { buildKaiPrompt, fixtureKaiChat, KaiAnswerSchema, type KaiContext } from '../../src/llm/kai-chat.js';

// Build 12 (docs/product.md 7.7): several words in one answer (93), the teaching moments (94), Kai's memory (95).
// The pure parts: shapes, rules and what Kai reads. The database side is in test/integration/kai-b12.test.ts.
const NOW = new Date('2026-12-09T10:00:00Z');
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const word = (w: string) => ({ word: w, translation: `${w} en`, example: `Tengo **${w}**.`, exampleTranslation: `I have ${w}.` });
const memory = (over: Partial<KaiMemory> = {}): KaiMemory => ({
  now: NOW.toISOString(),
  onboarding: { job: null, goal: null, targetDate: null, targetNote: null, firstWords: null },
  asked: [],
  behaviour: { activeDays: 0, swipes: { gotIt: 0, hard: 0, tooEasy: 0 }, openers: { shown: 0, answered: 0, tapped: 0, typed: 0 }, wordsAdded: 0, decksMade: 0 },
  teach: NOTHING_TAUGHT,
  ...over,
});
const ctx = (over: Partial<KaiContext> = {}): KaiContext => ({ name: 'Maya', learningLanguage: 'Spanish', nativeLanguage: 'English', cefr: 'A2', knownWords: 800, goal: 'travel', goalOther: null, interests: [], notes: [], history: [], words: { total: 5, reviewedLastDay: 5, dueNow: 0, sample: [] }, opening: false, firstVisit: false, userText: 'Hi', ...over });
const lines = [{ text: 'Hola', translation: 'Hi' }];

// ---- 93 ----
test('several words: bad entries are dropped, a word named twice shows once, at most 10; nothing good = no list', () => {
  expect(KaiWordsSchema.parse([word('pan'), { word: '' }, word('queso'), word('PAN'), 'x'])).toEqual([word('pan'), word('queso')]);
  expect(KaiWordsSchema.parse(Array.from({ length: 14 }, (_, i) => word(`w${i}`)))).toHaveLength(MAX_WORDS);
  expect(KaiWordsSchema.parse([{ word: 'x' }])).toBeUndefined();
  expect(KaiWordsSchema.parse('no')).toBeUndefined();
  expect(KaiWordsSchema.parse(undefined)).toBeUndefined();
  // On Kai's answer a bad list never fails the lines.
  expect(KaiAnswerSchema.parse({ lines, words: 7 }).words).toBeUndefined();
  expect(KaiAnswerSchema.parse({ lines, words: [word('pan'), word('queso')] }).words).toHaveLength(2);
});

test('Kai is asked for several words only when the app can show them; a table is named in the chat so far', () => {
  const one = buildKaiPrompt(ctx({ tab: {} })).system;
  expect(one).toContain('One card per answer, for the most useful word');
  expect(one).not.toContain('"words"');
  const many = buildKaiPrompt(ctx({ tab: { manyWords: true } })).system;
  expect(many).toContain('names 2 or more words');
  expect(many).toContain(`at most ${MAX_WORDS}`);
  expect(many).toContain('"words": [{"word": string');
  expect(wordInHistory('Here', undefined, [word('pan'), word('queso')])).toBe('Here [word cards: pan = pan en; queso = queso en]');
  expect(wordInHistory('Here', word('pan'))).toBe('Here [word card: pan = pan en]');
  expect(wordInHistory('Here', undefined)).toBe('Here');
});

test('the stand-in gives a table for a list after a colon, only to an app that can show it', async () => {
  const many = (await fixtureKaiChat.answer(ctx({ userText: 'Add these: manzana, pan y queso', tab: { manyWords: true } }))) as { words: { word: string }[] };
  expect(many.words.map((w) => w.word)).toEqual(['manzana', 'pan', 'queso']);
  expect(((await fixtureKaiChat.answer(ctx({ userText: 'Add these: manzana, pan', tab: {} }))) as { words?: unknown }).words).toBeUndefined();
});

// ---- 94 ----
test('the teaching rules: only what was never done, adding a word first, one moment in 2 days, the same thing after 14 days, 3 times at most', () => {
  expect(mayTeach(NOTHING_TAUGHT, NOW)).toEqual(['add_word', 'make_deck']);
  expect(dueTeach(NOTHING_TAUGHT, NOW)).toBe('add_word');
  expect(dueTeach({ ...NOTHING_TAUGHT, addedWord: true }, NOW)).toBe('make_deck');
  expect(dueTeach({ addedWord: true, madeDeck: true, taught: [] }, NOW)).toBeNull();
  const taught = (...t: [TeachState['taught'][number]['what'], number][]): TeachState => ({ ...NOTHING_TAUGHT, taught: t.map(([what, days]) => ({ what, at: ago(days) })) });
  // A moment yesterday: nothing today. Two days ago: the other thing.
  expect(mayTeach(taught(['add_word', TEACH_GAP_DAYS - 1]), NOW)).toEqual([]);
  expect(mayTeach(taught(['add_word', TEACH_GAP_DAYS]), NOW)).toEqual(['make_deck']);
  // The same thing again only after 14 days.
  expect(mayTeach(taught(['add_word', TEACH_AGAIN_DAYS - 1], ['make_deck', TEACH_AGAIN_DAYS - 3]), NOW)).toEqual([]);
  expect(dueTeach(taught(['add_word', TEACH_AGAIN_DAYS], ['make_deck', TEACH_AGAIN_DAYS - 3]), NOW)).toBe('add_word');
  // Three times is enough.
  const thrice = taught(...Array.from({ length: TEACH_TIMES }, (_, i): ['add_word', number] => ['add_word', 20 * (i + 1)]));
  expect(mayTeach(thrice, NOW)).toEqual(['make_deck']);
  expect(teachOf('teach_word')).toBe('add_word');
  expect(teachOf('teach_deck')).toBe('make_deck');
  expect(teachOf('quiz')).toBeNull();
});

// Hamid, 2026-12-09: the two changes to the teaching rules (docs/product.md 7.7).
test('once the learner did the thing, it is never taught again, however long ago it was taught or however few times', () => {
  const taught = (...t: [TeachState['taught'][number]['what'], number][]) => t.map(([what, days]) => ({ what, at: ago(days) }));
  // Taught once, long ago, then they added a word: the 14 days are over and 2 times are left, but it never comes again.
  const didWord: TeachState = { addedWord: true, madeDeck: false, taught: taught(['add_word', 40]) };
  expect(mayTeach(didWord, NOW)).toEqual(['make_deck']);
  expect(mayTeach(didWord, NOW, { firstDay: true })).toEqual(['make_deck']);
  const didDeck: TeachState = { addedWord: false, madeDeck: true, taught: taught(['make_deck', 40]) };
  expect(mayTeach(didDeck, NOW)).toEqual(['add_word']);
  // Both done: nothing, on any day, the first day too.
  const both: TeachState = { addedWord: true, madeDeck: true, taught: taught(['add_word', 40], ['make_deck', 30]) };
  for (let days = 0; days < 400; days += 7) expect(mayTeach(both, new Date(NOW.getTime() + days * 86_400_000))).toEqual([]);
  expect(dueTeach(both, NOW, { firstDay: true })).toBeNull();
});

test('day 1: a teaching moment comes even though no 2 days have passed; it still counts, and the other rules stay', () => {
  const state = (...t: [TeachState['taught'][number]['what'], number][]): TeachState => ({ ...NOTHING_TAUGHT, taught: t.map(([what, days]) => ({ what, at: ago(days) })) });
  expect(dueTeach(NOTHING_TAUGHT, NOW, { firstDay: true })).toBe('add_word');
  // Kai brought one up in a talk an hour ago: on another day nothing is taught, on day 1 the other one is.
  const justNow = state(['add_word', 1 / 24]);
  expect(dueTeach(justNow, NOW)).toBeNull();
  expect(dueTeach(justNow, NOW, { firstDay: true })).toBe('make_deck');
  // The same one is not said twice in 14 days, on day 1 too; both said = nothing.
  expect(dueTeach(state(['add_word', 1 / 24], ['make_deck', 1 / 48]), NOW, { firstDay: true })).toBeNull();
  // What they did is never taught, on day 1 too.
  expect(dueTeach({ ...NOTHING_TAUGHT, addedWord: true }, NOW, { firstDay: true })).toBe('make_deck');
  // The day-1 moment is one of the 3 times: after it, two more and then never again.
  const times = (n: number) => state(...Array.from({ length: n }, (_, i): ['add_word', number] => ['add_word', 20 * (i + 1)]));
  expect(mayTeach(times(TEACH_TIMES - 1), NOW)).toContain('add_word');
  expect(mayTeach(times(TEACH_TIMES), NOW)).not.toContain('add_word');
  expect(mayTeach(times(TEACH_TIMES), NOW, { firstDay: true })).not.toContain('add_word');
});

test('the teaching moments are in Kai\'s plan only in a talk, when one is allowed; `taught` is one of the two names or nothing', () => {
  const talk = ctx({ memory: memory() });
  expect(teachNow(talk)).toEqual(['add_word', 'make_deck']);
  const system = buildKaiPrompt(talk).system;
  expect(system).toContain('Teaching moments (part of your plan for this learner)');
  expect(system).toContain('Did you know you can add your own words?');
  expect(system).toContain('You can make a deck on any topic. Which topic?');
  expect(system).toContain('"taught": "add_word" | "make_deck" | null');
  // Not in a hello, not about an event, not while they answer a lesson or add a word, not with no memory.
  expect(teachNow(ctx({ memory: memory(), opening: true, userText: null }))).toEqual([]);
  expect(teachNow(ctx({ memory: memory(), tab: { opener: { kind: 'teach_word' } } }))).toEqual([]);
  expect(teachNow(ctx({ memory: memory(), tab: { asked: 'add_word' } }))).toEqual([]);
  expect(teachNow(ctx())).toEqual([]);
  expect(buildKaiPrompt(ctx()).system).not.toContain('Teaching moments');
  // A learner who did both: nothing to teach.
  expect(buildKaiPrompt(ctx({ memory: memory({ teach: { addedWord: true, madeDeck: true, taught: [] } }) })).system).not.toContain('Teaching moments');
  // What was taught is a fact Kai reads.
  expect(teachAbility.facts(ctx({ memory: memory({ teach: { ...NOTHING_TAUGHT, taught: [{ what: 'make_deck', at: ago(3) }] } }) }))).toEqual(['You already taught them about making a deck on any topic (1 time, last on 2026-12-06).']);
  expect(KaiAnswerSchema.parse({ lines, taught: 'make_deck' }).taught).toBe('make_deck');
  expect(KaiAnswerSchema.parse({ lines, taught: 'everything' }).taught).toBeUndefined();
  expect(KaiAnswerSchema.parse({ lines }).taught).toBeUndefined();
});

test('the opener\'s lesson lines are Hamid\'s words', () => {
  expect(ENGLISH_SCRIPT.teachWord!.replaceAll('**', '')).toContain('Did you know you can add your own words? Tell me one you’d like to learn');
  expect(ENGLISH_SCRIPT.teachDeck!.replaceAll('**', '')).toMatch(/^You can make a deck on any topic .*Which topic\?$/);
});

// ---- 95 ----
test('Kai\'s memory, as Kai reads it: the first chat, what it asked, how the learner behaves, and what follows from it', () => {
  const m = memory({
    onboarding: { job: 'nurse', goal: 'talk to patients', targetDate: '2027-03-01', targetNote: 'moving to Madrid', firstWords: 'hospital words' },
    asked: [{ day: '2026-12-08', kind: 'quiz', word: 'cuenta', answered: true }, { day: '2026-12-07', kind: 'teach_word', word: null, answered: false }],
    behaviour: { activeDays: 5, swipes: { gotIt: 10, hard: 9, tooEasy: 1 }, openers: { shown: 4, answered: 3, tapped: 1, typed: 2 }, wordsAdded: 2, decksMade: 0 },
  });
  const text = memoryLines(m).join('\n');
  expect(text).toContain('What you remember about them');
  expect(text).toContain('From your first chat with them (onboarding): what they do: nurse; what they want to reach in the next months: talk to patients; their date: 2027-03-01 (moving to Madrid); what they wanted to learn first: hospital words.');
  expect(text).toContain('2026-12-08 quiz about "cuenta" (answered); 2026-12-07 you can add your own words (not answered)');
  expect(text).toContain('they practiced on 5 of the last 7 days');
  expect(text).toContain('of 20 swipes this week 10 were Got it, 9 Hard and 1 Too easy');
  expect(text).toContain('they answered 3 of your last 4 openers (1 by tapping, 2 by writing)');
  expect(text).toContain('they added 2 words of their own and made 0 decks of their own');
  expect(text).toContain('Many words feel hard for them');
  expect(text).toContain('They like to write');
  // It is in the prompt, next to Kai's notes (one memory).
  const prompt = buildKaiPrompt(ctx({ memory: m, notes: ['Likes football'] })).user;
  expect(prompt).toContain('- Likes football');
  expect(prompt).toContain('What you remember about them');
  // A learner we know nothing about: only how they behave.
  expect(memoryLines(memory())).toHaveLength(2);
  expect(buildKaiPrompt(ctx()).user).not.toContain('What you remember');
  // Other hints.
  expect(memoryLines(memory({ behaviour: { ...m.behaviour, swipes: { gotIt: 5, hard: 0, tooEasy: 6 }, openers: { shown: 3, answered: 0, tapped: 0, typed: 0 } } })).join('\n')).toMatch(/too easy for them[\s\S]*rarely answer your openers/);
});

test('Kai is one chat: a line said in another place says where, in the chat so far', () => {
  const p = buildKaiPrompt(ctx({ history: [{ from: 'kai', text: 'What do you do?', place: 'in your first chat, the onboarding' }, { from: 'user', text: 'I am a nurse', place: 'in your first chat, the onboarding' }, { from: 'kai', text: 'Hola' }] })).user;
  expect(p).toContain('it is one chat, and a place in brackets says where a line was said');
  expect(p).toContain('Kai (in your first chat, the onboarding): What do you do?');
  expect(p).toContain('Learner (in your first chat, the onboarding): I am a nurse');
  expect(p).toContain('Kai: Hola');
  const card = buildKaiPrompt(ctx({ tab: { card: { word: 'cuenta', translation: 'bill' } } })).user;
  expect(card).toContain('The learner opened you from their card of "cuenta" (bill)');
});
