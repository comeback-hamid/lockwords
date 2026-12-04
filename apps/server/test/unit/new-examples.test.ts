import { beforeAll, beforeEach, expect, test } from 'vitest';

import { createApp, type CardsStore, type ReviewCard, type UsersStore } from '../../src/app.js';
import type { AskInput, WordAsker } from '../../src/llm/ask-word.js';
import { claudeUseItJudge, claudeWordAsker } from '../../src/llm/claude.js';
import { askNew, repeats, sameExample } from '../../src/llm/examples.js';
import { fixtureUseItJudge, fixtureWordAsker } from '../../src/llm/fixture.js';
import type { UseItInput, UseItJudge } from '../../src/llm/use-it.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Round 2, part 3 (docs/v2/round-2.md): an example Kai gives is never the card's own example and never one Kai
// already gave for that word. The server keeps the given examples per card and checks before it answers.

test('the same example: letter case, marks, emoji and the bold stars do not make it new', () => {
  expect(sameExample('I left a *tip* for the waiter.', '💡 "I left a **tip** for the waiter!"')).toBe(true);
  expect(sameExample('I left a tip for the waiter.', 'I left a tip for the waiter today.')).toBe(true); // one word more is not a new example
  expect(sameExample('I left a tip for the waiter.', 'She gave me a useful tip about cooking.')).toBe(false);
  expect(sameExample('', '')).toBe(false);
});

test('a repeat is found in the named examples and inside Kai’s lines', () => {
  const avoid = ['I left a *tip* for the waiter.'];
  expect(repeats({ lines: ['Here is one:'], examples: ['I left a tip for the waiter.'] }, avoid)).toBe(true);
  expect(repeats({ lines: ['💡 Sure! **I left a tip for the waiter.** Now you try.'] }, avoid)).toBe(true);
  expect(repeats({ lines: ['💡 Sure!'], examples: ['The tip was ten dollars.'] }, avoid)).toBe(false);
  expect(repeats({ lines: ['No example here.'] }, [])).toBe(false);
});

test('askNew: a repeat is asked again, at most twice; the first new answer is sent', async () => {
  const avoid = ['Old one here now.'];
  const answers = [{ lines: ['x'], examples: ['Old one here now.'] }, { lines: ['x'], examples: ['old one here now'] }, { lines: ['x'], examples: ['A brand new sentence.'] }];
  let calls = 0;
  expect(await askNew(async () => answers[calls++]!, avoid)).toBe(answers[2]);
  expect(calls).toBe(3);
  calls = 0;
  expect(await askNew(async () => (calls++, answers[2]!), avoid)).toBe(answers[2]);
  expect(calls).toBe(1);
});

test('askNew: three repeats in a row: the answer that is least like the old examples is sent, never an error', async () => {
  const avoid = ['I left a tip for the waiter.'];
  const answers = [{ lines: ['x'], examples: ['I left a tip for the waiter.'] }, { lines: ['x'], examples: ['I left a tip for the waiter today.'] }, { lines: ['x'], examples: ['I left a tip for the waiter.'] }];
  let calls = 0;
  expect(await askNew(async () => answers[calls++]!, avoid)).toBe(answers[1]);
  expect(calls).toBe(3);
});

// --- the routes ---

type Row = ReviewCard & { userId: string; known: boolean; hard: boolean; dueAt: Date | null };
let t: Awaited<ReturnType<typeof makeTestKeys>>;
let rows: Row[];
let given: string[];
let asker: WordAsker;
let judge: UseItJudge;
const users: UsersStore = { upsert: async (id, isGuest) => ({ id, isGuest, createdAt: new Date() }) };
const cards: CardsStore = {
  round: async () => [],
  get: async (userId, id) => rows.find((r) => r.userId === userId && r.id === id) ?? null,
  save: async () => {},
  hardWords: async () => [],
  languages: async () => ({ learningLanguage: 'en', nativeLanguage: 'fa' }),
  examples: async () => [...given],
  addExamples: async (_id, texts) => void given.push(...texts),
};
const A = '11111111-1111-4111-8111-111111111111';
const OWN = 'I left a *tip* for the waiter.';
let post: (path: string, body?: unknown) => Promise<Response>;

beforeAll(async () => {
  t = await makeTestKeys();
});
beforeEach(async () => {
  const sub = crypto.randomUUID();
  given = [];
  asker = fixtureWordAsker;
  judge = fixtureUseItJudge;
  rows = [{ id: A, userId: sub, deckId: 'd', deckTopic: 'Eating out', word: 'tip', translation: 'انعام', example: OWN, exampleTranslation: 't', stage: 1, known: false, hard: false, dueAt: null }];
  const token = await t.token({ sub });
  const app = createApp({ keys: t.keys, issuer: ISSUER, users, cards, useItJudge: { check: (i) => judge.check(i) }, wordAsker: { ask: (i) => asker.ask(i) } });
  post = (path, body) => Promise.resolve(app.request(path, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
});

test('ask: the model is told the card’s own example and every example given before; the new one is kept', async () => {
  const seen: AskInput[] = [];
  let n = 0;
  asker = { ask: async (i) => (seen.push(i), { lines: [`💡 Example ${++n}: **The tip was ${n} dollars.**`], examples: [`The tip was ${n} dollars.`] }) };
  for (let k = 0; k < 3; k++) expect((await post(`/v1/cards/${A}/ask`, { question: 'Show me an example' })).status).toBe(200);
  expect(seen.map((i) => i.avoid)).toEqual([[OWN], [OWN, 'The tip was 1 dollars.'], [OWN, 'The tip was 1 dollars.', 'The tip was 2 dollars.']]);
  expect(given).toEqual(['The tip was 1 dollars.', 'The tip was 2 dollars.', 'The tip was 3 dollars.']);
});

test('ask: an answer that repeats the card’s example is asked again and never sent', async () => {
  let calls = 0;
  asker = { ask: async () => (++calls === 1 ? { lines: ['💡 **I left a tip for the waiter.**'], examples: ['I left a tip for the waiter.'] } : { lines: ['💡 **A good tip makes a waiter smile.**'], examples: ['A good tip makes a waiter smile.'] }) };
  const res = await post(`/v1/cards/${A}/ask`, { question: 'Show me an example' });
  expect(await res.json()).toEqual({ lines: ['💡 **A good tip makes a waiter smile.**'] }); // `examples` is not part of the answer the app gets
  expect(calls).toBe(2);
  expect(given).toEqual(['A good tip makes a waiter smile.']);
});

test('ask: an example given in an earlier chat is not given again', async () => {
  given = ['A good tip makes a waiter smile.'];
  let calls = 0;
  asker = { ask: async () => (++calls <= 2 ? { lines: ['💡 A good tip makes a waiter smile!'] } : { lines: ['💡 My best tip: sleep early.'], examples: ['My best tip: sleep early.'] }) };
  expect(await (await post(`/v1/cards/${A}/ask`, { question: 'Another example' })).json()).toEqual({ lines: ['💡 My best tip: sleep early.'] });
  expect(calls).toBe(3);
});

test('ask: an answer with no example keeps nothing; a store with no example list (older tests) still answers', async () => {
  expect((await post(`/v1/cards/${A}/ask`, { question: 'Why “a”?' })).status).toBe(200);
  expect(given).toEqual([]);
});

test('make a sentence: Kai’s feedback follows the same rule', async () => {
  const seen: UseItInput[] = [];
  let calls = 0;
  judge = { check: async (i) => (seen.push(i), ++calls === 1 ? { good: true, lines: ['🎉 Great!', '💡 More natural: **I left a tip for the waiter.**'], examples: ['I left a tip for the waiter.'] } : { good: true, lines: ['🎉 Great!', '💡 More natural: **We always leave a tip here.**'], examples: ['We always leave a tip here.'] }) };
  const res = await post(`/v1/cards/${A}/use-it`, { sentence: 'I give tip to waiter.' });
  expect(((await res.json()) as { lines: string[] }).lines[1]).toContain('We always leave a tip here.');
  expect(seen[0]!.avoid).toEqual([OWN]);
  expect(given).toEqual(['We always leave a tip here.']);
});

test('the stand-ins give a new example on every ask', async () => {
  const one = await fixtureWordAsker.ask({ word: 'tip', translation: 'انعام', question: 'Show me an example', learningLanguage: 'en', nativeLanguage: 'fa', avoid: [OWN] });
  const two = await fixtureWordAsker.ask({ word: 'tip', translation: 'انعام', question: 'Show me an example', learningLanguage: 'en', nativeLanguage: 'fa', avoid: [OWN, ...(one.examples ?? [])] });
  expect(one.examples).toHaveLength(1);
  expect(two.examples).toHaveLength(1);
  expect(sameExample(one.examples![0]!, two.examples![0]!)).toBe(false);
});

test('the real models are told what not to repeat and asked to name their examples', async () => {
  const seen: string[] = [];
  const fetchFn = (text: string) =>
    (async (_url: unknown, init?: { body?: string }) => {
      seen.push(init?.body ?? '');
      return new Response(JSON.stringify({ content: [{ type: 'text', text }] }), { status: 200 });
    }) as unknown as typeof fetch;
  const avoid = [OWN, 'The tip was ten dollars.'];
  const answer = await claudeWordAsker('k', fetchFn('{"lines":["💡 **A good tip makes a waiter smile.**"],"examples":["A good tip makes a waiter smile."]}')).ask({ word: 'tip', translation: 'انعام', question: 'Another example', learningLanguage: 'English', nativeLanguage: 'Persian', avoid });
  expect(answer.examples).toEqual(['A good tip makes a waiter smile.']);
  await claudeUseItJudge('k', fetchFn('{"good":true,"lines":["🎉 Nice"],"followUp":null,"examples":[]}')).check({ word: 'tip', translation: 'انعام', sentence: 'I left a tip.', learningLanguage: 'English', nativeLanguage: 'Persian', avoid });
  for (const body of seen) {
    expect(body).toContain('I left a tip for the waiter.');
    expect(body).toContain('The tip was ten dollars.');
    expect(body).toMatch(/examples/);
  }
});
