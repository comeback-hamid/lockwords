import { expect, test } from 'vitest';

import { checkTexts, claudePlanTexts, fixturePlanTexts, textsPrompt } from '../../src/llm/plan-texts.js';
import { applyTailoring, claudePlanTailor, fixturePlanTailor, tailorPrompt } from '../../src/llm/tailor-plan.js';
import { buildChecks, checksPrompt, claudeQuickCheckMaker, fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { checkContent, claudeContentMaker, contentPrompt, fixtureContentMaker, type RawContent } from '../../src/plan/card-content.js';
import { appIsNative, type Learner } from '../../src/plan/learner.js';
import { makeTemplate } from '../fixtures/plan.js';

// V2 plan: the three AI tasks (tailor the plan, a card's content, quick checks). No real model here: the checks, the prompts and the stand-ins.

const learner: Learner = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', knownWords: 2800, cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, name: 'Maya', occupation: 'nurse', targetDate: '2027-01-20', targetNote: 'ready for my job interview', firstWords: 'words for a job interview' };
const template = makeTemplate('en-b1-b2-work', 5, 20);
const mine = { title: 'Your job interview', situation: 'Talking about yourself in an interview.', items: Array.from({ length: 20 }, (_, i) => ({ text: `interview ${i + 1}`, kind: 'phrase', band: 'at_level' })), spares: Array.from({ length: 5 }, (_, i) => ({ text: `hard ${i + 1}`, kind: 'idiom' })) };
const fakeFetch = (text: string, seen?: { body?: string }[]) =>
  (async (_url: unknown, init?: { body?: string }) => {
    seen?.push({ body: init?.body });
    return new Response(JSON.stringify({ content: [{ type: 'text', text }] }), { status: 200 });
  }) as unknown as typeof fetch;

test('tailoring: the personal deck comes first, the order is followed, left-out decks are dropped, titles get their translation', () => {
  const out = applyTailoring(template, { sentence: 'Ready for your interview on 20 January.', firstDeck: mine, order: [3, 1, 2, 5], titleTranslations: ['Tu entrevista', 'Tres', 'Uno', 'Dos', 'Cinco'] });
  expect(out.decks.map((d) => d.title)).toEqual(['Your job interview', 'Deck 3', 'Deck 1', 'Deck 2', 'Deck 5']);
  expect(out.decks.map((d) => d.titleTranslation)).toEqual(['Tu entrevista', 'Tres', 'Uno', 'Dos', 'Cinco']);
  expect(out).toMatchObject({ sentence: 'Ready for your interview on 20 January.', personal: true });
});

test('tailoring: a wrong order or too many dropped decks keeps the template’s order; wrong translations are left out', () => {
  const titles = template.decks.map((d) => d.title);
  expect(applyTailoring(template, { order: [1, 1, 9, 2] }).decks.map((d) => d.title)).toEqual(titles); // only 2 of 5 good numbers
  expect(applyTailoring(template, { order: [2, 1, 3, 4, 5], titleTranslations: ['uno'] }).decks.map((d) => [d.title, d.titleTranslation ?? null])).toEqual([['Deck 2', null], ['Deck 1', null], ['Deck 3', null], ['Deck 4', null], ['Deck 5', null]]);
  expect(applyTailoring(template, {})).toMatchObject({ sentence: null, personal: false });
  expect(() => applyTailoring(template, { firstDeck: { title: '' } })).toThrow();
});

test('the tailor prompt carries the skeleton and the learner’s answers', () => {
  const p = tailorPrompt({ learner, from: 'b1', to: 'b2', template });
  for (const part of ['nurse', 'words for a job interview', '2027-01-20', 'ready for my job interview', '1. Deck 1', 'word 5-20', 'Spanish', '20 to 30']) expect(p).toContain(part);
});

test('the stand-in tailor: a first deck only when the learner asked for something; the real one sends the strongest model', async () => {
  const asked = applyTailoring(template, await fixturePlanTailor.tailor({ learner, from: 'b1', to: 'b2', template }));
  expect(asked.personal).toBe(true);
  expect(asked.decks[0]!.items).toHaveLength(20);
  expect(applyTailoring(template, await fixturePlanTailor.tailor({ learner: { ...learner, firstWords: null, occupation: null, targetNote: null }, from: 'b1', to: 'b2', template })).personal).toBe(false);
  expect((await fixturePlanTailor.skeleton({ learner: { ...learner, learningLanguage: 'es' }, from: 'a0', to: 'a1' }) as { decks: unknown[] }).decks.length).toBeGreaterThan(2);
  const seen: { body?: string }[] = [];
  const raw = await claudePlanTailor('k', fakeFetch('{"sentence": "You can reach B2.", "firstDeck": null, "order": [1,2,3,4,5], "titleTranslations": []}', seen)).tailor({ learner, from: 'b1', to: 'b2', template });
  expect(applyTailoring(template, raw).sentence).toBe('You can reach B2.');
  expect(JSON.parse(seen[0]!.body!).model).toBe('claude-fable-5-2');
});

const words = [{ text: 'follow up', kind: 'phrasal_verb' }, { text: 'deadline', kind: 'word' }];
const rawContent: [RawContent, RawContent] = [
  { word: 'follow up', translation: 'hacer seguimiento', example: 'I will *follow up* with the client.', example_translation: 'Haré seguimiento con el cliente.', meaning: 'To contact someone again about something.', picture: 'a person sending a second email' },
  { word: 'deadline', translation: 'fecha límite', example: 'My *deadline* is Friday.', example_translation: 'Mi fecha límite es el viernes.', meaning: 'The deadline of a task.', picture: 'a calendar with a red circle' },
];

test('card content: one card per word, in order; asterisks go; a meaning that repeats the word is left out; a missing word fails', () => {
  const out = checkContent(words, rawContent, true);
  expect(out).toEqual([
    { translation: 'hacer seguimiento', example: 'I will follow up with the client.', exampleTranslation: 'Haré seguimiento con el cliente.', meaning: 'To contact someone again about something.', pictureHint: 'a person sending a second email' },
    { translation: 'fecha límite', example: 'My deadline is Friday.', exampleTranslation: 'Mi fecha límite es el viernes.', pictureHint: 'a calendar with a red circle' },
  ]);
  expect(checkContent(words, rawContent, false)[0]).not.toHaveProperty('meaning');
  expect(checkContent(words, [rawContent[1], rawContent[0]], false)[0]!.translation).toBe('hacer seguimiento'); // matched by the word, not by the place
  expect(() => checkContent(words, [rawContent[0]], false)).toThrow('deadline');
  expect(() => checkContent(words, [rawContent[0], { ...rawContent[1], example: ' ' }], false)).toThrow('deadline');
});

test('the content prompt names the words, the two languages and the level; the meaning only for the top band', async () => {
  const p = contentPrompt(learner, { title: 'Talking in meetings', situation: 'In a meeting at work.' }, words);
  for (const part of ['1. follow up', '2. deadline', 'Spanish', 'English', 'Talking in meetings', 'nurse']) expect(p).toContain(part);
  expect(p).not.toContain('- meaning:');
  expect(contentPrompt({ ...learner, knownWords: 4000 }, { title: 'T', situation: null }, words)).toContain('- meaning:');
  expect(checkContent(words, await fixtureContentMaker.content(learner, { title: 'T', situation: null }, words), false)).toHaveLength(2);
  expect(checkContent(words, await claudeContentMaker('k', fakeFetch(JSON.stringify({ cards: rawContent }))).content(learner, { title: 'T', situation: null }, words), true)).toHaveLength(2);
});

const card = { word: 'follow up', translation: 'hacer seguimiento', meaning: 'To contact someone again.' }; // build 18 (item 112): an option is 5 words at most, so the pinned meaning is shorter
const rawCheck = { word: 'follow up', gap_sentence: 'I will ___ with the client after the meeting.', gap_answer: 'follow up', gap_wrong: 'give up', gap_wrongs: ['put off'], meaning_wrong: ['rendirse', 'hacer seguimiento', 'llegar tarde', 'posponer'] };
const first = () => 0; // a "random" number that never shuffles

// Hamid, 2026-12-14: always three answers (fill the gap had 2 options here).
test('quick checks: fill the gap has 3 options and hides the word; pick the meaning has 3, in the learner’s language up to B1', () => {
  const [gap, meaning] = buildChecks(card, rawCheck, 'native', [], first);
  expect(gap).toMatchObject({ type: 'gap', prompt: 'I will ______ with the client after the meeting.', optionsIn: 'target' });
  expect([...gap!.options].sort()).toEqual(['follow up', 'give up', 'put off']);
  expect(gap!.options[gap!.answer]).toBe('follow up');
  expect(meaning).toMatchObject({ type: 'meaning', prompt: 'follow up', optionsIn: 'native' });
  expect(meaning!.options).toHaveLength(3);
  expect(meaning!.options[meaning!.answer]).toBe('hacer seguimiento');
  expect(new Set(meaning!.options).size).toBe(3); // the wrong option that equals the right one is not used
});

test('quick checks: from B2 the options are meanings in the learned language; a bad check is left out, never guessed', () => {
  const target = buildChecks(card, { ...rawCheck, meaning_wrong: ['To stop trying.', 'To arrive late.'] }, 'target', [], first)[1]!;
  expect(target).toMatchObject({ optionsIn: 'target' });
  expect(target.options[target.answer]).toBe('To contact someone again.');
  // No meaning on the card: the check falls back to the learner's language, filled from the other cards of the deck.
  const fallback = buildChecks({ word: 'deadline', translation: 'fecha límite' }, { ...rawCheck, meaning_wrong: [] }, 'target', ['reunión', 'fecha límite', 'jefe'], first)[1]!;
  expect(fallback).toMatchObject({ optionsIn: 'native' });
  expect([...fallback.options].sort()).toEqual(['fecha límite', 'jefe', 'reunión']);
  // A gap sentence with no gap, or a wrong option that is the answer: no gap check. No wrong meanings at all: no meaning check.
  expect(buildChecks(card, { ...rawCheck, gap_sentence: 'I will follow up.' }, 'native', [], first).map((c) => c.type)).toEqual(['meaning']);
  expect(buildChecks(card, { ...rawCheck, gap_wrong: 'Follow up', meaning_wrong: [] }, 'native', [], first)).toEqual([]);
  expect(buildChecks(card, undefined, 'native', ['a', 'b'], first).map((c) => c.type)).toEqual(['meaning']);
});

test('the right option is not always first', () => {
  const places = new Set(Array.from({ length: 30 }, () => buildChecks(card, rawCheck, 'native', [])[1]!.answer));
  expect(places.size).toBeGreaterThan(1);
});

test('the quick-check prompt and the two makers', async () => {
  const p = checksPrompt(learner, [{ word: 'follow up' }, { word: 'deadline' }], 'native');
  for (const part of ['1. follow up', '2. deadline', '______', 'Spanish']) expect(p).toContain(part);
  expect(checksPrompt(learner, [{ word: 'x' }], 'target')).toContain('short meanings in English');
  const fixture = await fixtureQuickCheckMaker.checks(learner, [{ word: 'follow up' }], 'native');
  expect(buildChecks(card, fixture[0], 'native', [], first)).toHaveLength(2);
  expect(await claudeQuickCheckMaker('k', fakeFetch(JSON.stringify({ checks: [rawCheck] }))).checks(learner, [{ word: 'follow up' }], 'native')).toEqual([rawCheck]);
});

// The plan in the learner's own language (docs/product.md 7.6): the sentence and every deck name.
test('the app language of a learner: their choice wins, else their own language for brand new and beginner', () => {
  expect(appIsNative({ level: 'brand_new', appLanguage: null })).toBe(true);
  expect(appIsNative({ level: 'beginner' })).toBe(true);
  expect(appIsNative({ level: 'some_basics', appLanguage: null })).toBe(false);
  expect(appIsNative({ level: 'advanced', appLanguage: 'native' })).toBe(true);
  expect(appIsNative({ level: 'brand_new', appLanguage: 'target' })).toBe(false);
});

// Round 2 (docs/v2/round-2.md part 8) replaced "tailoring also carries the sentence in the learner's own language":
// the tailoring model reads what the learner wants to learn first, so it no longer writes the sentence (test/unit/plan-sentence.test.ts).
test('tailoring is not asked for the sentence on the plan band, in either language', () => {
  const prompt = tailorPrompt({ learner, from: 'b1', to: 'b2', template });
  expect(prompt).not.toContain('"sentence"');
  expect(prompt).not.toContain('"sentenceTranslation"');
  expect(prompt).toContain('"titleTranslations": the title of every deck of the new plan in Spanish');
});

test('plan texts: one call translates the sentence and all deck names; a wrong count is refused', async () => {
  const input = { learningLanguage: 'en', nativeLanguage: 'fa', sentence: 'Ready for Istanbul in March 2027.', titles: ['At the airport', 'Ordering food'] };
  expect(checkTexts(input, { sentence: ' آماده برای استانبول. ', titles: ['در فرودگاه', ' سفارش غذا '] })).toEqual({ sentence: 'آماده برای استانبول.', titles: ['در فرودگاه', 'سفارش غذا'] });
  expect(checkTexts({ ...input, sentence: null }, { sentence: 'x', titles: ['a', ''] })).toEqual({ sentence: null, titles: ['a', null] }); // no sentence asked: none kept; an empty name is none
  expect(() => checkTexts(input, { sentence: 'x', titles: ['only one'] })).toThrow();
  const prompt = textsPrompt(input);
  expect(prompt).toContain('Persian');
  expect(prompt).toContain('1. At the airport\n2. Ordering food');
  expect(prompt).toContain('Ready for Istanbul in March 2027.');

  const seen: { body?: string }[] = [];
  const raw = await claudePlanTexts('k', fakeFetch('{"sentence": "s", "titles": ["a", "b"]}', seen)).translate(input);
  expect(checkTexts(input, raw)).toEqual({ sentence: 's', titles: ['a', 'b'] });
  expect(JSON.parse(seen[0]!.body!).model).toBe('claude-fable-5-2'); // Hamid, 2026-12-08: the strongest model for all content
  expect(checkTexts(input, await fixturePlanTexts.translate(input))).toEqual({ sentence: '[fa] Ready for Istanbul in March 2027.', titles: ['[fa] At the airport', '[fa] Ordering food'] });
});
