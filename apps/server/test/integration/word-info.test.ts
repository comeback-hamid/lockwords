import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createDecksStore } from '../../src/db/decks.js';
import { createLearnerPlanStore } from '../../src/db/plan.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { createWordInfoStore } from '../../src/db/word-info.js';
import { loadEnv } from '../../src/env.js';
import { fixtureQuickCheckMaker, GAP } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureWordInfoMaker, type WordInfoMaker } from '../../src/llm/word-info.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { healWordInfo, INFO_AGAIN_MS } from '../../src/review/word-info.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Hamid, 2026-12-14, on the real database: the word info line's codes come with every card (round, deck page, card
// pop-up); a card with none has no `info` and gets it filled; a gap sentence's translation goes only to A0 and A1.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-word-info-`);
for (const id of ['en-a1-a2', 'en-b1-b2']) writeFileSync(`${dir}/${id}.json`, JSON.stringify(makeTemplate(id, 4, 10)));

const plan = createLearnerPlanStore(db);
const cards = createCardsStore(db);
const infoStore = createWordInfoStore(db);
const deps: PlanDeps = { plan, templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };
const NOW = new Date('2026-12-14T10:00:00Z');
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;
let asked: string[] = []; // who the round asked a fill for; the test runs the fill itself, after the round was read
const heal = (userId: string) => healWordInfo({ store: infoStore, maker: fixtureWordInfoMaker, now: () => NOW }, userId);

beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, learnerPlan: plan, planJobs: inlinePlanJobs(deps), reviewNow: () => NOW, wordInfo: async (userId) => asked.push(userId) });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(() => pool.end());

type Info = { pos: string; register?: string; note?: string; level?: string };
type Card = { id: string; word: string; info?: Info };
type Check = { type: string; prompt: string; options: string[]; answer: number; translation?: string; translationAnswer?: string };
type Round = { items: { kind: string; card: Card; check?: Check }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const a1 = { learningLanguage: 'en', nativeLanguage: 'es', level: 'beginner', knownWords: 400, cefr: 'A1', goal: 'travel', goalOther: null, interests: [] };
const b1 = { ...a1, level: 'intermediate', knownWords: 2800, cefr: 'B1' };

async function learner(profile: typeof a1) {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', { ...profile, wordsPerDay: 5 })).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const decks = (await json<{ decks: { id: string }[] }>(me('/v1/plan'))).decks;
  return { sub, me, decks };
}
const FIXTURE = { pos: 'phrase', register: 'everyday', level: 'B1' }; // the stand-in's info; "word 1-1" is two words

test('a prepared card carries its info in the round, on the deck page and in the card pop-up', async () => {
  const l = await learner(b1);
  const round = await json<Round>(l.me('/v1/review'));
  expect(round.items.length).toBeGreaterThan(0);
  for (const item of round.items) expect(item.card.info).toEqual(FIXTURE);
  const deck = await json<{ cards: Card[] }>(l.me(`/v1/decks/${l.decks[0]!.id}`));
  expect(deck.cards.map((c) => c.info)).toEqual(deck.cards.map(() => FIXTURE));
  expect((await json<Card>(l.me(`/v1/cards/${deck.cards[0]!.id}`))).info).toEqual(FIXTURE);
});

test('a special fact is sent in place of the register: never 4 parts', async () => {
  const l = await learner(b1);
  const [first] = (await json<{ cards: Card[] }>(l.me(`/v1/decks/${l.decks[0]!.id}`))).cards;
  await db.execute(sql`update cards set info = '{"pos":"verb","register":"everyday","note":"irregular","level":"A2"}'::jsonb where id = ${first!.id}`);
  const again = (await json<{ cards: Card[] }>(l.me(`/v1/decks/${l.decks[0]!.id}`))).cards[0]!;
  expect(again.info).toEqual({ pos: 'verb', note: 'irregular', level: 'A2' });
});

test('an older word has no info: nothing is sent, and it is filled when a round is read', async () => {
  const l = await learner(b1);
  for (const deck of l.decks) await db.execute(sql`update cards set info = null where deck_id = ${deck.id}`);
  asked = [];
  const before = await json<Round>(l.me('/v1/review'));
  for (const item of before.items) expect(item.card).not.toHaveProperty('info');
  expect(asked).toHaveLength(1); // reading a round starts the fill
  const filled = await heal(asked[0]!);
  expect(filled).toBeGreaterThanOrEqual(10); // every card that has its content (a skeleton word has none yet)
  const after = await json<Round>(l.me('/v1/review'));
  for (const item of after.items) expect(item.card.info).toEqual(FIXTURE);
  expect(await heal(asked[0]!)).toBe(0); // nothing left: no second call
});

test('a fill that failed is tried again a day later, not on every round; another learner’s cards are never touched', async () => {
  const [l, other] = [await learner(b1), await learner(b1)];
  await db.execute(sql`update cards set info = null where deck_id in (${l.decks[0]!.id}, ${other.decks[0]!.id})`);
  let calls = 0;
  const down: WordInfoMaker = { info: async () => { calls++; throw new Error('busy'); } };
  asked = [];
  await l.me('/v1/review');
  const userId = asked[0]!;
  expect(await healWordInfo({ store: infoStore, maker: down, now: () => NOW }, userId)).toBe(0);
  expect(await healWordInfo({ store: infoStore, maker: down, now: () => NOW }, userId)).toBe(0);
  expect(calls).toBe(1);
  const nextDay = new Date(NOW.getTime() + INFO_AGAIN_MS + 1000);
  expect(await healWordInfo({ store: infoStore, maker: fixtureWordInfoMaker, now: () => nextDay }, userId)).toBe(10);
  const left = (await db.execute<{ n: number }>(sql`select count(*)::int as n from cards where deck_id = ${other.decks[0]!.id} and info is null`)).rows[0]!.n;
  expect(left).toBe(10);
  // The script's list has them (and no skeleton word: a card with no content yet).
  const { todo } = await infoStore.missing(100_000);
  expect(todo.filter((t) => t.word.startsWith('word 1-')).length).toBeGreaterThanOrEqual(10);
  expect(todo.every((t) => t.example !== '' && t.language)).toBe(true);
});

test('fill the gap: 3 options for everyone; the translation with its gap only for a learner at A0 or A1', async () => {
  const gapOf = async (profile: typeof a1) => {
    const l = await learner(profile);
    const round = await json<Round>(l.me('/v1/review'));
    const gap = round.items.find((i) => i.check?.type === 'gap')?.check;
    expect(gap).toBeDefined();
    return { l, gap: gap! };
  };
  const low = await gapOf(a1);
  expect(low.gap.options).toHaveLength(3);
  expect(low.gap.translation).toBe(`≈ I often say ${GAP} at work.`);
  expect(low.gap.translationAnswer).toMatch(/^≈ word/);
  const high = await gapOf(b1);
  expect(high.gap.options).toHaveLength(3);
  expect(high.gap).not.toHaveProperty('translation');
  expect(high.gap).not.toHaveProperty('translationAnswer');
  // A learner who was A1 when the check was made and is B1 now gets none.
  expect((await low.l.me('/v1/profile', 'PUT', { ...b1, wordsPerDay: 5 })).status).toBe(200);
  const later = (await json<Round>(low.l.me('/v1/review'))).items.find((i) => i.check?.type === 'gap')?.check;
  if (later) expect(later).not.toHaveProperty('translation');
});
