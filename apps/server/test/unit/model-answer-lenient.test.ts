import { expect, test } from 'vitest';

import { applyChange, type ChangeDeck } from '../../src/llm/change-plan.js';
import { applyTailoring, SkeletonAnswerSchema } from '../../src/llm/tailor-plan.js';
import { TemplateSchema, type Template } from '../../src/plan/template.js';

// Code review 2026-12-02 (docs/v2/code-review.md, I1): one bad item in a model's answer (a word over 60 characters,
// a long situation) failed the whole answer: the personal first deck was lost, a plan for a language with no template
// failed, a plan change failed. Now the bad item is left out and the rest is kept. Template files stay strict.
const LONG = 'x'.repeat(61);
const items = (title: string, n = 20) => Array.from({ length: n }, (_, i) => ({ text: `${title} ${i + 1}`, kind: 'word', band: 'at_level' }));
const deck = (title: string) => ({ title, situation: 'S', items: items(title), spares: [{ text: `${title} spare`, kind: 'word' }] });
const template: Template = { id: 't', learning: 'en', from: 'b1', to: 'b2', decks: [deck('Deck 1'), deck('Deck 2'), deck('Deck 3')] } as Template;

test('the personal first deck keeps its good words when one word is too long', () => {
  const firstDeck = { ...deck('For you'), items: [...items('For you'), { text: LONG, kind: 'word', band: 'easy' }], situation: 's'.repeat(400) };
  const out = applyTailoring(template, { sentence: 'You can reach B2.', firstDeck, order: [1, 2, 3] });
  expect(out.personal).toBe(true);
  expect(out.decks[0]!.title).toBe('For you');
  expect(out.decks[0]!.items).toHaveLength(20);
  expect(out.decks[0]!.situation).toBeNull();
});

test('a too-long sentence is dropped, not the whole answer', () => {
  expect(applyTailoring(template, { sentence: 's'.repeat(200), order: [1, 2, 3] })).toMatchObject({ sentence: null, personal: false });
});

test('a skeleton for a language with no template survives one bad word', () => {
  const answer = SkeletonAnswerSchema.parse({ sentence: 'Hi', decks: [{ ...deck('A'), items: [...items('A'), { text: LONG }, { text: '' }, 7] }] });
  expect(answer.decks[0]!.items).toHaveLength(20);
});

test('a plan change survives one bad word in a new deck', () => {
  const decks: ChangeDeck[] = [1, 2, 3].map((n) => ({ id: `d${n}`, title: `Deck ${n}`, titleTranslation: null, situation: null, items: items(`Deck ${n}`) as ChangeDeck['items'], spares: [] }));
  const added = { ...deck('New one'), items: [...items('New one'), { text: LONG, kind: 'word', band: 'easy' }], titleTranslation: 't'.repeat(300) };
  const r = applyChange({ decks, from: 'b1', taken: [] }, { add: [{ after: 1, deck: added }] });
  expect(r.adds).toHaveLength(1);
  expect(r.adds[0]!.deck.items).toHaveLength(20);
});

test('a template file is still strict: one bad word fails it', () => {
  expect(TemplateSchema.safeParse({ ...template, decks: [{ ...deck('A'), items: [...items('A'), { text: LONG }] }] }).success).toBe(false);
});

// I2: quick-check options from the model are text and short, or they are left out. A wrong type used to throw and
// fail the whole deck's preparation.
import { buildChecks, checkFor, GAP } from '../../src/llm/quick-checks.js';

test('a quick check with values that are not text, or options that are too long, never throws', () => {
  const card = { word: 'hello', translation: 'hola' };
  const bad = { word: 5, gap_sentence: `Say ${GAP} to her.`, gap_answer: 7, gap_wrong: { x: 1 }, meaning_wrong: [3, 'adiós', 'y'.repeat(200), 'gracias'] } as never;
  const out = buildChecks(card, bad, 'native', [], () => 0);
  expect(out.map((c) => c.type)).toEqual(['meaning']); // the gap check has no good wrong option: left out
  expect(out[0]!.options).toEqual(['hola', 'adiós', 'gracias']);
  expect(() => checkFor([bad], [{ word: 'hello' }], 0)).not.toThrow();
});

// I3: a word's sound is small. A huge answer (a model that talks on) is not kept: it would be saved and served to everyone.
import { MAX_SOUND_BYTES, openaiSpeechMaker } from '../../src/voice/speech.js';

test('a sound bigger than the cap is thrown away', async () => {
  const answer = (bytes: number) => (async () => new Response(JSON.stringify({ choices: [{ message: { audio: { data: Buffer.alloc(bytes).toString('base64'), transcript: 'hello' } } }] }), { status: 200 })) as unknown as typeof fetch;
  await expect(openaiSpeechMaker('k', answer(MAX_SOUND_BYTES + 1)).say('hello', 'en')).rejects.toThrow(/too big/);
  await expect(openaiSpeechMaker('k', answer(20_000)).say('hello', 'en')).resolves.toHaveLength(20_000);
});
