import { expect, test } from 'vitest';

import { checkTemplate, normalize } from '../../src/templates/checks.js';
import { templateCsv } from '../../src/templates/csv.js';
import { goodTemplate } from '../../src/templates/fixture.js';
import { JOURNEYS, TemplateSchema, templateId } from '../../src/templates/shape.js';

const rules = (t: unknown) => checkTemplate(t as never).map((p) => p.rule);

test('a good template has no problems, at every level', () => {
  for (const j of JOURNEYS) expect(checkTemplate(goodTemplate(j))).toEqual([]);
});

test('the nine journeys of the contract', () => {
  expect(JOURNEYS.map(templateId)).toEqual(['en-a0-a1', 'en-a1-a2', 'en-a2-b1', 'en-b1-b2', 'en-b2-c1', 'en-c1-c2', 'en-b1-b2-work', 'en-b2-c1-work', 'en-b1-b2-ielts']);
});

test('the shape is the contract shape', () => {
  const t = goodTemplate(JOURNEYS[6]!);
  expect(TemplateSchema.parse(t)).toEqual(t);
  expect(Object.keys(t)).toEqual(['id', 'learning', 'from', 'to', 'focus', 'decks', 'judged']);
  expect(Object.keys(t.decks[0]!)).toEqual(['title', 'situation', 'items', 'spares']);
  expect(Object.keys(t.decks[0]!.items[0]!)).toEqual(['text', 'kind', 'band']);
  expect(Object.keys(t.decks[0]!.spares[0]!)).toEqual(['text', 'kind']);
});

test('a broken shape is one problem, not a crash', () => {
  expect(rules({ id: 'x' })).toEqual(['shape']);
  const t = goodTemplate(JOURNEYS[3]!);
  (t.decks[0]!.items[0] as { kind: string }).kind = 'proverb';
  expect(rules(t)).toEqual(['shape']);
});

test('the id must match the journey', () => {
  const t = goodTemplate(JOURNEYS[3]!);
  t.id = 'en-b1-b2-work';
  expect(rules(t)).toEqual(['id']);
});

test('normalize: case, punctuation and a leading to / a / an / the do not make a new item', () => {
  expect(normalize('Follow up.')).toBe(normalize('to follow  up'));
  expect(normalize('The deadline')).toBe('deadline');
  expect(normalize("How's it going?")).toBe(normalize('hows it going'));
  expect(normalize('to')).toBe('to');
});

test('the same item in two decks is a duplicate that names both decks', () => {
  const t = goodTemplate(JOURNEYS[6]!);
  t.decks[2]!.items[1]!.text = 'follow up';
  t.decks[2]!.items[1]!.kind = 'phrasal_verb';
  t.decks[16]!.items[4]!.text = 'Follow up.';
  t.decks[16]!.items[4]!.kind = 'phrasal_verb';
  const problems = checkTemplate(t);
  expect(problems.map((p) => p.rule)).toEqual(['duplicate']);
  expect(problems[0]!.deck).toBe(16);
  expect(problems[0]!.text).toContain('deck 3');
  expect(problems[0]!.text).toContain('deck 17');
});

test('a spare that is also an item is a duplicate', () => {
  const t = goodTemplate(JOURNEYS[3]!);
  t.decks[1]!.spares[0] = { text: t.decks[8]!.items[3]!.text, kind: t.decks[8]!.items[3]!.kind };
  expect(rules(t)).toEqual(['duplicate']);
});

test('a deck title is used once', () => {
  const t = goodTemplate(JOURNEYS[3]!);
  t.decks[5]!.title = t.decks[4]!.title.toUpperCase();
  expect(rules(t)).toEqual(['title']);
});

test('A0: no idioms, phrasal verbs or collocations, also not as spares', () => {
  const t = goodTemplate(JOURNEYS[0]!);
  t.decks[0]!.items[0] = { text: 'piece of cake', kind: 'idiom', band: 'easy' };
  t.decks[1]!.items[0] = { text: 'get up', kind: 'phrasal_verb', band: 'easy' };
  t.decks[2]!.spares[0] = { text: 'make a call', kind: 'collocation' };
  expect(rules(t)).toEqual(['kind', 'kind', 'kind']);
});

test('A1: no idioms; phrasal verbs are fine', () => {
  const t = goodTemplate(JOURNEYS[1]!);
  t.decks[0]!.items[0] = { text: 'get up', kind: 'phrasal_verb', band: 'easy' };
  expect(rules(t)).toEqual([]);
  t.decks[0]!.items[1] = { text: 'piece of cake', kind: 'idiom', band: 'easy' };
  expect(rules(t)).toEqual(['kind']);
});

test('A0: at most 30 % of a deck are phrases', () => {
  const t = goodTemplate(JOURNEYS[0]!);
  const deck = t.decks[0]!;
  deck.items.forEach((it, i) => { if (i < 5) { it.kind = 'phrase'; it.text = `say zz${i} now`; } });
  expect(rules(t)).toEqual(['phrases']);
});

test('counts: items per deck, spares, decks', () => {
  const b1 = goodTemplate(JOURNEYS[3]!);
  b1.decks[0]!.items = b1.decks[0]!.items.slice(0, 19);
  b1.decks[1]!.spares = b1.decks[1]!.spares.slice(0, 4);
  expect(rules(b1).filter((r) => r !== 'mix')).toEqual(['items', 'spares']);

  const a0 = goodTemplate(JOURNEYS[0]!);
  a0.decks[0]!.items.push({ text: 'zzone', kind: 'word', band: 'easy' }, { text: 'zztwo', kind: 'word', band: 'easy' }, { text: 'zzthree', kind: 'word', band: 'easy' }, { text: 'zzfour', kind: 'word', band: 'easy' });
  expect(rules(a0)).toEqual(['items']);

  const few = goodTemplate(JOURNEYS[3]!);
  few.decks = few.decks.slice(0, 35);
  expect(rules(few)).toEqual(['decks']);
});

test('the mix: each band has its share in a deck (not at A0)', () => {
  const t = goodTemplate(JOURNEYS[3]!);
  t.decks[7]!.items.forEach((it) => (it.band = 'at_level'));
  const problems = checkTemplate(t);
  expect(problems.map((p) => p.rule)).toEqual(['mix', 'mix']);
  expect(problems[0]!.deck).toBe(7);

  const a0 = goodTemplate(JOURNEYS[0]!);
  a0.decks[7]!.items.forEach((it) => (it.band = 'easy'));
  expect(rules(a0)).toEqual([]);
});

test('from B1 up, at most half of the items are single words', () => {
  const t = goodTemplate(JOURNEYS[4]!);
  t.decks.forEach((d, di) => d.items.forEach((it, i) => { if (i % 4 !== 0) { it.kind = 'word'; it.text = `zz${di}q${i}`; } }));
  expect(rules(t)).toEqual(['words']);
});

test('kind and length: a word is short, a collocation is not one word, nothing is a sentence', () => {
  const t = goodTemplate(JOURNEYS[3]!);
  t.decks[0]!.items[0] = { text: 'one two three', kind: 'word', band: 'easy' };
  t.decks[0]!.items[1] = { text: 'single', kind: 'collocation', band: 'easy' };
  t.decks[0]!.items[2] = { text: 'this is a very long sentence that nobody can learn', kind: 'phrase', band: 'easy' };
  expect(rules(t)).toEqual(['kind', 'kind', 'length']);
});

test('CSV: deck, item, kind, band; spares last with the band "spare"; quotes kept safe', () => {
  const t = goodTemplate(JOURNEYS[3]!);
  t.decks = [{ title: 'Meetings, "live"', situation: 's', items: [{ text: 'follow up', kind: 'phrasal_verb', band: 'at_level' }], spares: [{ text: 'circle back', kind: 'phrasal_verb' }] }];
  expect(templateCsv(t)).toBe('deck,item,kind,band\n"1. Meetings, ""live""",follow up,phrasal_verb,at_level\n"1. Meetings, ""live""",circle back,phrasal_verb,spare\n');
});

test('the review page: every deck with its line and its words by band, spares last', async () => {
  const { reviewPage } = await import('../../src/templates/review.js');
  const t = goodTemplate(JOURNEYS[0]!);
  const page = reviewPage([t]);
  expect(page).toContain('# English: A0 to A1, everyday life (`en-a0-a1`)');
  expect(page).toContain('40 decks, 480 words.');
  expect(page).toContain('## 1. Deck 1\n*When you need the words of deck 1.* (12 words)');
  expect(page).toContain('- **Easy:** w0x0 · w0x1 · w0x2');
  expect(page).toContain('- **Spares (harder):** w0x12 · ');
});
