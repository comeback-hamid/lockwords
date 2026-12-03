import { beforeAll, beforeEach, expect, test } from 'vitest';

import { createApp, type CardsStore, type ReviewCard, type UsersStore } from '../../src/app.js';
import type { AskInput } from '../../src/llm/ask-word.js';
import { claudeUseItJudge } from '../../src/llm/claude.js';
import { asksForExample } from '../../src/llm/examples.js';
import { fixtureUseItJudge, fixtureWordAsker } from '../../src/llm/fixture.js';
import type { UseItInput } from '../../src/llm/use-it.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Round 2, part 3, found on the first full build: in Make a sentence a typed "another example" was judged as the
// learner's sentence. A typed ask for an example is a request: Kai gives a new example, and nothing is judged.

test('asksForExample: short asks in English and other languages are requests', () => {
  for (const text of ['another example', 'Give me an example', 'Show me an example', 'example please', 'one more example?', 'Can you give me another example', 'مثال بزن', 'یک مثال دیگر', 'otro ejemplo', 'un autre exemple', 'noch ein Beispiel', 'bir örnek daha', 'ещё пример', 'مثال آخر', 'もう一つ例', 'Examples?']) expect(asksForExample(text, 'flesh out'), text).toBe(true);
});

test('asksForExample: a sentence is never a request, also when it has the word "example" in it', () => {
  expect(asksForExample('I still need to flesh out my ideas.', 'flesh out')).toBe(false);
  expect(asksForExample('For example, I flesh out my plan every morning before work starts.', 'flesh out')).toBe(false); // uses the word: an attempt
  expect(asksForExample('This is a good example of a deadline.', 'example')).toBe(false); // the word itself is "example"
  expect(asksForExample('My teacher gave an example of the past tense in class yesterday and I wrote it down.', 'tense')).toBe(false); // long: a sentence
  expect(asksForExample('', 'tip')).toBe(false);
});

type Row = ReviewCard & { userId: string; known: boolean; hard: boolean; dueAt: Date | null };
let t: Awaited<ReturnType<typeof makeTestKeys>>;
let rows: Row[];
let given: string[];
let saved: number;
let judged: UseItInput[];
let asked: AskInput[];
const users: UsersStore = { upsert: async (id, isGuest) => ({ id, isGuest, createdAt: new Date() }) };
const cards: CardsStore = {
  round: async () => [],
  get: async (userId, id) => rows.find((r) => r.userId === userId && r.id === id) ?? null,
  save: async () => void saved++,
  hardWords: async () => [],
  languages: async () => ({ learningLanguage: 'en', nativeLanguage: 'fa' }),
  examples: async () => [...given],
  addExamples: async (_id, texts) => void given.push(...texts),
};
const A = '11111111-1111-4111-8111-111111111111';
const OWN = 'I still need to *flesh out* my ideas for the dashboard.';
let post: (path: string, body?: unknown) => Promise<Response>;

beforeAll(async () => {
  t = await makeTestKeys();
});
beforeEach(async () => {
  const sub = crypto.randomUUID();
  given = [];
  saved = 0;
  judged = [];
  asked = [];
  rows = [{ id: A, userId: sub, deckId: 'd', deckTopic: 'Work', word: 'flesh out', translation: 'کامل کردن', example: OWN, exampleTranslation: 't', stage: 1, known: false, hard: false, dueAt: null }];
  const token = await t.token({ sub });
  const app = createApp({ keys: t.keys, issuer: ISSUER, users, cards, useItJudge: { check: (i) => (judged.push(i), fixtureUseItJudge.check(i)) }, wordAsker: { ask: (i) => (asked.push(i), fixtureWordAsker.ask(i)) } });
  post = (path, body) => Promise.resolve(app.request(path, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
});

test('use-it: a typed "another example" is not judged: Kai gives a new example, the word does not move', async () => {
  const res = await post(`/v1/cards/${A}/use-it`, { sentence: 'another example' });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { good: boolean; lines: string[]; movedUp: boolean; stage: number; followUp: string | null };
  expect(judged).toEqual([]); // never checked as a sentence
  expect(asked.map((i) => [i.question, i.avoid])).toEqual([['another example', [OWN]]]);
  expect(body).toMatchObject({ good: false, movedUp: false, stage: 1, followUp: null });
  expect(body.lines.join(' ')).toContain('Example 2'); // the stand-in's new example (the card's own is number 1)
  expect(body.lines.join(' ')).not.toContain('flesh out my ideas for the dashboard');
  expect(given).toHaveLength(1); // kept, so the next ask is new again
  expect(saved).toBe(0);
});

test('use-it: three typed asks in a row give three different examples', async () => {
  const lines: string[] = [];
  for (const sentence of ['give me an example', 'another example', 'یک مثال دیگر']) lines.push(((await (await post(`/v1/cards/${A}/use-it`, { sentence })).json()) as { lines: string[] }).lines[0]!);
  expect(new Set(lines).size).toBe(3);
  expect(given).toHaveLength(3);
  expect(asked[2]!.avoid).toHaveLength(3); // the card's own and the two given before
});

test('use-it: a real sentence is still judged, and a good one still moves the word', async () => {
  const body = (await (await post(`/v1/cards/${A}/use-it`, { sentence: 'We flesh out the plan, for example.' })).json()) as { good: boolean; movedUp: boolean };
  expect(asked).toEqual([]);
  expect(judged).toHaveLength(1);
  expect(body).toMatchObject({ good: true, movedUp: true });
});

test('use-it: a server with no word asker still answers (the judge takes it)', async () => {
  const sub = rows[0]!.userId;
  const app = createApp({ keys: t.keys, issuer: ISSUER, users, cards, useItJudge: fixtureUseItJudge });
  const res = await app.request(`/v1/cards/${A}/use-it`, { method: 'POST', headers: { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ sentence: 'another example' }) });
  expect(res.status).toBe(200);
});

test('the judge is told: a request that is not a sentence is never called wrong, in any language', async () => {
  let prompt = '';
  const fetchFn = (async (_url: unknown, init?: { body?: unknown }) => {
    prompt = JSON.stringify(JSON.parse(String(init?.body)).messages);
    return new Response(JSON.stringify({ content: [{ type: 'text', text: '{"good":false,"lines":["💡 x"]}' }], usage: {} }), { status: 200 });
  }) as unknown as typeof fetch;
  await claudeUseItJudge('k', fetchFn).check({ word: 'flesh out', translation: 't', sentence: 'می‌شه یه نمونه بگی؟', learningLanguage: 'English', nativeLanguage: 'Persian' });
  expect(prompt).toMatch(/not .{0,40}sentence|request/i);
  expect(prompt).toMatch(/example/i);
  expect(prompt).toMatch(/any language/i);
});
