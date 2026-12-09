import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createDecksStore } from '../../src/db/decks.js';
import { createPicturesStore } from '../../src/db/pictures.js';
import { createLearnerPlanStore } from '../../src/db/plan.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { createWidgetStore } from '../../src/db/widget.js';
import { loadEnv } from '../../src/env.js';
import { fixtureSheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { createProfileViewStore } from '../../src/profile/store.js';
import { inlineSpareJobs } from '../../src/review/spare.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// SRS and plant growth (item 107, docs/product.md 7.5) on the real database: unseen words, planting, slow growth,
// misses, the counts, undo, the one-time update of old learners, and the harder word after Too easy.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-growth-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));

const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const cards = createCardsStore(db);
const deps: PlanDeps = { plan, pictures, sheetMaker: fixtureSheetMaker(), templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };
const spareJobs = inlineSpareJobs({ plan, cards, contentMaker: fixtureContentMaker, checkMaker: fixtureQuickCheckMaker });

const DAY = 86_400_000;
const START = new Date('2026-12-09T10:00:00Z');
let now = START;
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), spareJobs, widget: createWidgetStore(db), profileView: createProfileViewStore(db), reviewNow: () => now });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
beforeEach(() => {
  now = START;
});
afterAll(() => pool.end());

type Card = { id: string; deckId: string; word: string; stage: number; planted?: boolean; known?: boolean };
type Item = { kind: 'card' | 'check'; card: Card; check?: { id: string; answer: number }; practice?: boolean };
type Round = { items: Item[]; cards: Card[] };
type Plan = { learnedWords: number; plantedWords?: number; decks: { id: string; wordCount: number; stages: number[]; growth?: number[]; planted?: number }[] };
type Swiped = { id: string; stage: number; known: boolean; hard: boolean; backInDays: number | null; planted?: boolean; replacement?: { id: string; word: string } };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
const tick = () => (now = new Date(now.getTime() + 1000));
const nextDay = (n = 1) => (now = new Date(START.getTime() + n * DAY));

async function learner(wordsPerDay = 5) {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', { ...profile, wordsPerDay })).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const getPlan = () => json<Plan>(me('/v1/plan'));
  const decks = (await getPlan()).decks;
  const round = () => json<Round>(me('/v1/review'));
  const swipe = (id: string, direction: string) => (tick(), me(`/v1/cards/${id}/swipe`, 'POST', { direction }));
  const deckCards = async (at = 0) => (await json<{ cards: Card[] }>(me(`/v1/decks/${decks[at]!.id}`))).cards;
  const row = async (id: string) => (await db.execute(sql`select stage, known, hard, misses, planted_at is not null as planted, extract(epoch from due_at)::float8 * 1000 as due_ms, last_miss_at is not null as missed from cards where id = ${id}`)).rows[0] as { stage: number; known: boolean; hard: boolean; misses: number; planted: boolean; due_ms: number | null; missed: boolean };
  const newCards = async () => (await round()).items.filter((i) => i.kind === 'card' && !i.practice && i.card.planted === false).map((i) => i.card);
  return { sub, me, decks, getPlan, round, swipe, deckCards, row, newCards };
}

test('day 1 plants seeds, day 2 the seeds are review cards that grow; every count tells unseen from planted', async () => {
  const l = await learner(5);
  // Before the first swipe: nothing is a plant.
  const before = await l.getPlan();
  expect(before).toMatchObject({ learnedWords: 0, plantedWords: 0 });
  expect(before.decks[0]).toMatchObject({ planted: 0 });
  expect(before.decks[0]!.growth).toEqual(Array(20).fill(-1));
  expect(before.decks[0]!.stages).toEqual(Array(20).fill(0)); // as before, for the apps that are out
  expect(await json(l.me('/v1/memory'))).toMatchObject({ byStage: [60, 0, 0, 0, 0, 0], unseen: 60, planted: [0, 0, 0, 0, 0, 0] });

  const [c1, c2, c3, c4, c5] = await l.newCards();
  expect(c1).toMatchObject({ stage: 0, planted: false });
  expect(await json(l.swipe(c1!.id, 'got_it'))).toMatchObject({ stage: 0, planted: true, known: false, hard: false, backInDays: 1 }); // a seed: no jump
  expect(await json(l.swipe(c2!.id, 'hard'))).toMatchObject({ stage: 0, planted: true, hard: true, backInDays: 1 });
  expect(await json(l.swipe(c3!.id, 'too_easy'))).toMatchObject({ stage: 0, planted: false, known: true, backInDays: null });
  await l.swipe(c4!.id, 'got_it');
  await l.swipe(c5!.id, 'got_it');
  expect(await l.row(c1!.id)).toMatchObject({ stage: 0, planted: true, misses: 0, due_ms: now.getTime() - 4000 + DAY });
  expect(await l.row(c2!.id)).toMatchObject({ stage: 0, planted: true, hard: true, misses: 1, missed: true });
  expect(await l.row(c3!.id)).toMatchObject({ stage: 0, planted: false, known: true }); // Too easy never plants

  const day1 = await l.getPlan();
  expect(day1).toMatchObject({ learnedWords: 4, plantedWords: 4 });
  expect(day1.decks[0]).toMatchObject({ planted: 4 });
  expect(day1.decks[0]!.growth!.filter((g) => g === 0)).toHaveLength(4);
  expect(day1.decks[0]!.growth!.filter((g) => g === -1).length).toBe(day1.decks[0]!.wordCount - 4);
  expect(day1.decks[0]!.stages.every((s) => s === 0)).toBe(true);
  expect(await json(l.me('/v1/memory'))).toMatchObject({ planted: [4, 0, 0, 0, 0, 0], new: expect.any(Number) });
  expect((await json<{ today: object }>(l.me('/v1/review/summary'))).today).toMatchObject({ planted: 4, watered: 0, grew: 0 });
  expect((await l.deckCards()).find((c) => c.id === c1!.id)).toMatchObject({ stage: 0, planted: true });
  expect((await l.deckCards()).filter((c) => c.planted === false).length).toBeGreaterThan(10);

  // Day 2: the four seeds are due. They are review cards: they take none of today's five new words.
  nextDay();
  expect(await json(l.me('/v1/review/home'))).toMatchObject({ newCount: 5, dueCount: 4 });
  const round = await l.round();
  expect(round.cards.filter((c) => c.planted).map((c) => c.id).sort()).toEqual([c1!.id, c2!.id, c4!.id, c5!.id].sort());
  expect(await json(l.swipe(c1!.id, 'got_it'))).toMatchObject({ stage: 1, planted: true, backInDays: 3 }); // a sprout
  expect(await json(l.swipe(c2!.id, 'got_it'))).toMatchObject({ stage: 1, hard: true }); // the first Got it after a miss: still on the lock screen
  expect(await l.row(c2!.id)).toMatchObject({ misses: 0 });
  const fresh = (await l.deckCards()).filter((c) => c.planted === false && !c.known).slice(0, 6);
  for (const c of fresh.slice(0, 5)) expect((await l.swipe(c.id, 'got_it')).status).toBe(200);
  expect((await l.swipe(c4!.id, 'hard')).status).toBe(200); // a due seed after today's new words are used up
  expect(await l.row(c4!.id)).toMatchObject({ stage: 0, hard: true, misses: 1 });
  expect((await l.swipe(fresh[5]!.id, 'got_it')).status).toBe(409); // a sixth new word
  expect((await json<{ today: object }>(l.me('/v1/review/summary'))).today).toMatchObject({ planted: 5, watered: 3, grew: 2 });

  // Remembered twice in a row: off the lock screen.
  nextDay(4);
  expect(await json(l.swipe(c2!.id, 'got_it'))).toMatchObject({ stage: 2, hard: false, backInDays: 7 });
});

test('two misses in a row on different days take a word down one stage; a second miss the same day does not count', async () => {
  const l = await learner(5);
  const [c1, c2] = await l.newCards();
  await db.execute(sql`update cards set stage = 3, planted_at = ${new Date(START.getTime() - 30 * DAY)}, due_at = ${START}, last_reviewed_at = ${new Date(START.getTime() - 30 * DAY)} where id = ${c1!.id}`);
  expect(await json(l.swipe(c1!.id, 'hard'))).toMatchObject({ stage: 3, hard: true, backInDays: 1 });
  expect(await l.row(c1!.id)).toMatchObject({ stage: 3, misses: 1 });
  // The same day, a practice check of that word answered wrong: nothing more is lost.
  const [check] = (await db.execute(sql`select id, answer from quick_checks where card_id = ${c1!.id} order by created_at, id limit 1`)).rows as { id: string; answer: number }[];
  await db.execute(sql`insert into review_days (user_id, review_day, practiced) values (${l.sub}, '2026-12-09', jsonb_build_object(${c1!.id}::text, jsonb_build_object((select type from quick_checks where id = ${check!.id}), 'later'))) on conflict (user_id, review_day) do update set practiced = excluded.practiced`);
  tick();
  expect(await json(l.me(`/v1/checks/${check!.id}/answer`, 'POST', { choice: check!.answer === 0 ? 1 : 0 }))).toMatchObject({ correct: false, stage: 3 });
  expect(await l.row(c1!.id)).toMatchObject({ stage: 3, misses: 1 });
  nextDay();
  expect(await json(l.swipe(c1!.id, 'hard'))).toMatchObject({ stage: 2, hard: true, backInDays: 1 });
  expect(await l.row(c1!.id)).toMatchObject({ stage: 2, misses: 2 });
  nextDay(2);
  expect(await json(l.swipe(c1!.id, 'got_it'))).toMatchObject({ stage: 3 });
  expect(await l.row(c1!.id)).toMatchObject({ misses: 0, hard: true });
  expect(c2).toBeDefined();
});

test('a quick check on a due seed: right grows it, wrong is a miss', async () => {
  const l = await learner(5);
  const [c1, c2] = await l.newCards();
  await l.swipe(c1!.id, 'got_it');
  await l.swipe(c2!.id, 'got_it');
  nextDay();
  const checkOf = async (cardId: string) => (await db.execute(sql`select id, answer from quick_checks where card_id = ${cardId} and type = 'meaning' limit 1`)).rows[0] as { id: string; answer: number };
  const [k1, k2] = [await checkOf(c1!.id), await checkOf(c2!.id)];
  tick();
  expect(await json(l.me(`/v1/checks/${k1.id}/answer`, 'POST', { choice: k1.answer }))).toEqual({ correct: true, stage: 1 });
  tick();
  expect(await json(l.me(`/v1/checks/${k2.id}/answer`, 'POST', { choice: k2.answer === 0 ? 1 : 0 }))).toEqual({ correct: false, stage: 0 });
  expect(await l.row(c2!.id)).toMatchObject({ stage: 0, hard: true, misses: 1, planted: true });
});

test('undo of a first sight makes the word unseen again; undo of a miss gives the misses back', async () => {
  const l = await learner(5);
  const [c1] = await l.newCards();
  await l.swipe(c1!.id, 'hard');
  const undone = await json<{ card: Card }>(l.me('/v1/review/undo', 'POST'));
  expect(undone.card).toMatchObject({ id: c1!.id, stage: 0, planted: false });
  expect(await l.row(c1!.id)).toMatchObject({ planted: false, misses: 0, missed: false, hard: false, due_ms: null });
  expect((await l.newCards())[0]!.id).toBe(c1!.id); // a new word again
  expect((await l.getPlan()).plantedWords).toBe(0);

  await db.execute(sql`update cards set stage = 2, planted_at = ${new Date(START.getTime() - 9 * DAY)}, due_at = ${START}, misses = 1, last_miss_at = ${new Date(START.getTime() - DAY)}, hard = true where id = ${c1!.id}`);
  await l.swipe(c1!.id, 'hard');
  expect(await l.row(c1!.id)).toMatchObject({ stage: 1, misses: 2 });
  expect((await json<{ card: Card }>(l.me('/v1/review/undo', 'POST'))).card).toMatchObject({ stage: 2, planted: true });
  expect(await l.row(c1!.id)).toMatchObject({ stage: 2, misses: 1, planted: true, missed: true });
});

test('a restored Too easy word that was never planted waits as a new word', async () => {
  const l = await learner(5);
  const [c1] = await l.newCards();
  await l.swipe(c1!.id, 'too_easy');
  expect((await l.me(`/v1/cards/${c1!.id}/restore`, 'POST')).status).toBe(200);
  expect(await l.row(c1!.id)).toMatchObject({ planted: false, known: false, due_ms: null });
});

test('Too easy: the word that takes the place is harder than the word that left; with none harder, the hardest left', async () => {
  const l = await learner(5);
  const [c1, c2] = await l.newCards();
  const deckId = l.decks[0]!.id;
  const spares = (texts: string[]) => db.execute(sql`update decks set spares = ${JSON.stringify(texts.map((text) => ({ text, kind: 'word' })))}::jsonb where id = ${deckId}`);
  const left = async () => ((await db.execute(sql`select spares from decks where id = ${deckId}`)).rows[0]!.spares as { text: string }[]).map((s) => s.text);
  await spares(['door', 'water', 'window', 'ubiquitous']);
  await db.execute(sql`update cards set word = 'table' where id = ${c1!.id}`);
  await db.execute(sql`update cards set word = 'serendipity' where id = ${c2!.id}`);
  // "door" and "water" are more common than "table": the first harder spare is "window".
  expect((await json<Swiped>(l.swipe(c1!.id, 'too_easy'))).replacement).toMatchObject({ word: 'window' });
  expect(await left()).toEqual(['door', 'water', 'ubiquitous']);
  expect((await db.execute(sql`select band, planted_at from cards where replaces_card_id = ${c1!.id}`)).rows[0]).toEqual({ band: 'stretch', planted_at: null });
  // Nothing is harder than a rare word: the hardest spare left.
  await spares(['door', 'table', 'water']);
  expect((await json<Swiped>(l.swipe(c2!.id, 'too_easy'))).replacement).toMatchObject({ word: 'table' });
  expect(await left()).toEqual(['door', 'water']);
});

test('the one-time update for old learners: a word with a stage is planted on its last review day; stage 0 stays unseen', async () => {
  const l = await learner(5);
  const [a, b, c, d] = await l.deckCards();
  const reviewed = new Date('2026-11-20T08:00:00Z');
  await db.execute(sql`update cards set stage = 2, last_reviewed_at = ${reviewed}, due_at = ${START}, misses = 0, planted_at = null where id = ${a!.id}`);
  await db.execute(sql`update cards set stage = 1, last_reviewed_at = null, planted_at = null where id = ${b!.id}`); // no review time kept: the day the card was made
  await db.execute(sql`update cards set stage = 0, known = true, last_reviewed_at = ${reviewed}, planted_at = null where id = ${c!.id}`); // Too easy at stage 0
  const file = readFileSync(new URL('../../drizzle/0035_srs_growth.sql', import.meta.url), 'utf8');
  const updates = file.split('--> statement-breakpoint').map((s) => s.trim()).filter((s) => /^update/i.test(s));
  expect(updates).toHaveLength(1);
  await db.execute(sql.raw(updates[0]!));
  const rows = (await db.execute(sql`select id, stage, extract(epoch from planted_at)::float8 * 1000 as planted_ms, extract(epoch from created_at)::float8 * 1000 as created_ms, misses from cards where id in (${a!.id}, ${b!.id}, ${c!.id}, ${d!.id})`)).rows as { id: string; stage: number; planted_ms: number | null; created_ms: number; misses: number }[];
  const of = (id: string) => rows.find((r) => r.id === id)!;
  expect(of(a!.id)).toMatchObject({ stage: 2, planted_ms: reviewed.getTime(), misses: 0 });
  expect(of(b!.id).planted_ms).toBe(of(b!.id).created_ms);
  expect(of(c!.id).planted_ms).toBeNull();
  expect(of(d!.id)).toMatchObject({ stage: 0, planted_ms: null });
});
