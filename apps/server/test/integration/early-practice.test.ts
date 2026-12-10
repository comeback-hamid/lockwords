import { mkdtempSync, writeFileSync } from 'node:fs';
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
import { fixtureUseItJudge } from '../../src/llm/fixture.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Item 107 follow-up (Hamid, 2026-12-09), on the real database:
// 1. Practice shows early: in the very first round, and on day 2 when the seeds are due. The heavy type comes later.
// 2. An extra round ("Continue" with nothing left) always has words: new words mixed with early reviews.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-early-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));
writeFileSync(`${dir}/en-b1-b2.json`, JSON.stringify(makeTemplate('en-b1-b2', 6, 20)));

const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const cards = createCardsStore(db);
const deps: PlanDeps = { plan, pictures, sheetMaker: fixtureSheetMaker(), templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };

const DAY = 86_400_000;
const START = new Date('2026-12-02T10:00:00Z');
let now = START;
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string, v3: boolean) => Promise<Call>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), widget: createWidgetStore(db), useItJudge: fixtureUseItJudge, reviewNow: () => now });
  signIn = async (sub, v3) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC', ...(v3 ? { 'X-Practice': '3' } : {}) };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
beforeEach(() => {
  now = START;
});
afterAll(() => pool.end());

type Card = { id: string; word: string; stage: number; planted?: boolean };
type Check = { id: string; cardId: string; type: string; options: string[]; answer: number };
type Item = { kind: 'card' | 'check'; card: Card; check?: Check; practice?: boolean };
type Round = { items: Item[]; canContinue: boolean; cards: Card[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const tick = () => (now = new Date(now.getTime() + 1000));
const checksOf = (r: Round) => r.items.filter((i) => i.kind === 'check');
const LIGHT = ['meaning', 'gap', 'spell'];

async function learner(level: string, cefr: string, opts: { v3?: boolean; wordsPerDay?: number } = {}) {
  const sub = crypto.randomUUID();
  const me = await signIn(sub, opts.v3 ?? false);
  expect((await me('/v1/profile', 'PUT', { learningLanguage: 'en', nativeLanguage: 'es', level, knownWords: 1800, cefr, goal: 'travel', goalOther: null, interests: [], wordsPerDay: opts.wordsPerDay ?? 5 })).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const round = () => json<Round>(me('/v1/review'));
  const next = () => json<Round>(me('/v1/review/next', 'POST'));
  const swipe = (id: string, direction: string) => (tick(), me(`/v1/cards/${id}/swipe`, 'POST', { direction }));
  // A check answered right. Spell it and Make a sentence take text.
  const right = (i: Item) => (tick(), me(`/v1/checks/${i.check!.id}/answer`, 'POST', i.check!.type === 'spell' ? { choice: 0, text: i.card.word } : i.check!.type === 'sentence' ? { choice: 0, text: `I like the ${i.card.word} a lot.` } : { choice: i.check!.answer }));
  // Does every item of a round: Got it on a card, the right answer on a check.
  const doAll = async (r: Round) => {
    for (const i of r.items) expect((await (i.kind === 'check' ? right(i) : swipe(i.card.id, 'got_it'))).status).toBe(200);
  };
  const row = async (id: string) => (await db.execute(sql`select stage, hard, misses, extract(epoch from due_at)::float8 * 1000 as due from cards where id = ${id}`)).rows[0] as { stage: number; hard: boolean; misses: number; due: number };
  const events = async () => (await db.execute(sql`select count(*)::int as n from review_events where user_id = ${sub} and undone_at is null`)).rows[0]!.n as number;
  return { sub, me, round, next, swipe, right, doAll, row, events };
}

test('a brand-new learner meets practice in the very first round, and again on day 2 when the seeds are due', async () => {
  for (const [level, cefr, v3] of [['some_basics', 'A2', false], ['some_basics', 'A2', true], ['intermediate', 'B1', true]] as const) {
    now = START;
    const l = await learner(level, cefr, { v3 });
    // (a) The very first round: practice items are in it, and they are light.
    const first = await l.round();
    expect(checksOf(first).length).toBeGreaterThanOrEqual(1);
    expect(checksOf(first).every((i) => LIGHT.includes(i.check!.type))).toBe(true);
    expect(checksOf(first)[0]!.check!.type).toBe('meaning'); // the first practice a learner ever meets: pick the meaning
    await l.doAll(first);
    // (b) Day 2: the seeds are due, and some come as practice. A seed's practice is pick the meaning.
    now = new Date(START.getTime() + DAY);
    const day2 = await l.round();
    const seeds = checksOf(day2).filter((i) => i.card.planted && i.card.stage === 0);
    expect(seeds.length).toBeGreaterThanOrEqual(1);
    expect(seeds.every((i) => i.check!.type === 'meaning')).toBe(true);
    expect(day2.items.some((i) => i.kind === 'card' && i.card.planted === false)).toBe(true); // and today's new words
  }
}, 60_000);

test('the next type comes one stage after the seed; Make a sentence comes later than the light types', async () => {
  // Every word of the first round at `stage`, due today: the types of its quick checks for a V3 app.
  const typesAt = async (level: string, cefr: string, stage: number) => {
    now = START;
    const l = await learner(level, cefr, { v3: true });
    await l.doAll(await l.round());
    await db.execute(sql`update cards set stage = ${stage} where id in (select card_id from review_events where user_id = ${l.sub})`);
    now = new Date(START.getTime() + DAY);
    return [...new Set(checksOf(await l.round()).filter((i) => i.card.planted).map((i) => i.check!.type))].sort();
  };
  expect(await typesAt('some_basics', 'A2', 0)).toEqual(['meaning']);
  expect(await typesAt('some_basics', 'A2', 1)).toEqual(['spell']); // it was: from stage 2
  expect(await typesAt('some_basics', 'A2', 2)).toEqual(['gap']); // it was: from stage 3
  // (c) B1 and up: a seed never gets Make a sentence; a sprout gets fill the gap (one word in three: a sentence);
  // from stage 3 every word gets Make a sentence (it was: from stage 4).
  expect(await typesAt('intermediate', 'B1', 0)).toEqual(['meaning']);
  expect((await typesAt('intermediate', 'B1', 1)).every((t) => t === 'gap' || t === 'sentence')).toBe(true);
  expect(await typesAt('intermediate', 'B1', 3)).toEqual(['sentence']);
}, 60_000);

// Words of the first deck that the learner met on an earlier day and that are not due yet: the first is due in 2 days,
// the next in 3 days, and so on.
async function waitingWords(sub: string, from: number, count: number) {
  for (let k = 0; k < count; k++) {
    const due = new Date(START.getTime() + (2 + k) * DAY);
    await db.execute(sql`update cards set stage = 2, planted_at = ${new Date(START.getTime() - 9 * DAY)}, last_reviewed_at = ${new Date(START.getTime() - 5 * DAY)}, due_at = ${due} where word = ${`word 1-${from + k}`} and deck_id in (select id from decks where user_id = ${sub})`);
  }
}

test('an extra round is never empty: new words and early reviews take turns, past the day\'s cap; an early review that is right changes nothing, a Hard is a Hard', async () => {
  const l = await learner('some_basics', 'A2');
  await waitingWords(l.sub, 14, 7); // word 1-14 is due in 2 days, word 1-15 in 3 days, …
  await l.doAll(await l.round());
  // Round after round, until a round brings an early review: a word card, marked practice, of a word not met today.
  const early = (r: Round) => r.items.filter((i) => i.kind === 'card' && i.practice && /^word 1-(1[4-9]|20)$/.test(i.card.word));
  let extra: Round | null = null;
  for (let k = 0; k < 40 && !extra; k++) {
    const r = await l.next();
    expect(r.items.length).toBeGreaterThan(0); // never empty
    expect(r.canContinue).toBe(true);
    if (early(r).length > 0) extra = r;
    else await l.doAll(r);
  }
  expect(extra).not.toBeNull();
  // The day's cap (20 new words with 5 a day) is used up, and the round still brings new words: the learner asked for more.
  const started = (await db.execute(sql`select count(distinct card_id)::int as n from review_events where user_id = ${l.sub} and undone_at is null and before ->> 'plantedAt' is null`)).rows[0]!.n as number;
  expect(started).toBeGreaterThanOrEqual(20);
  // Item 128 (2026-12-09, "every round has at least 10 cards"): it was a round of 10 extra words that came only when a
  // round had nothing at all. Now the extra words also fill a round that is short of 10, so this round still has some
  // practice in it. The extra words are the same: about half and half, taking turns (an early review, a new word, …),
  // the early reviews the nearest day first, and never a word whose practice is in this round.
  const items = extra!.items;
  expect(items).toHaveLength(10);
  const kinds = items.map((i) => (i.kind === 'card' && i.practice ? 'early' : i.kind === 'card' && i.card.planted === false ? 'new' : 'other'));
  const added = kinds.filter((k) => k !== 'other');
  const turns = Math.min(added.filter((k) => k === 'early').length, added.filter((k) => k === 'new').length);
  expect(turns).toBeGreaterThanOrEqual(2);
  expect(added.slice(0, 2 * turns)).toEqual(Array.from({ length: turns }, () => ['early', 'new']).flat());
  expect(Math.abs(added.filter((k) => k === 'early').length - added.filter((k) => k === 'new').length)).toBeLessThanOrEqual(1);
  const inPractice = items.filter((i) => i.kind === 'check').map((i) => i.card.word);
  expect(early(extra!).map((i) => i.card.word)).toEqual(['word 1-14', 'word 1-15', 'word 1-16', 'word 1-17', 'word 1-18', 'word 1-19', 'word 1-20'].filter((w) => !inPractice.includes(w)).slice(0, early(extra!).length));
  expect((await l.next()).items.map((i) => i.card.id)).toEqual(items.map((i) => i.card.id)); // asked again: the same round

  // An early review that is right: the word was not due, so its stage and its day stay. No history row.
  const [e1, e2] = early(extra!) as [Item, Item];
  const n1 = items.find((i) => i.kind === 'card' && !i.practice && i.card.planted === false)!;
  const before = await l.row(e1.card.id);
  const rows = await l.events();
  const got = await l.swipe(e1.card.id, 'got_it');
  expect(got.status).toBe(200);
  expect(await got.json()).toMatchObject({ stage: 2, hard: false, backInDays: null });
  expect(await l.row(e1.card.id)).toEqual(before);
  expect(await l.events()).toBe(rows);
  // It counts as watered today.
  const watered = async () => (await json<{ today: { watered: number } }>(l.me('/v1/review/summary'))).today.watered;
  const wateredBefore = await watered();
  // A Hard on an early review is a Hard: the same stage, back tomorrow, a hard word.
  expect(await json(l.swipe(e2.card.id, 'hard'))).toMatchObject({ stage: 2, hard: true, backInDays: 1 });
  expect(await l.row(e2.card.id)).toMatchObject({ stage: 2, hard: true, misses: 1 });
  expect(await watered()).toBe(wateredBefore + 1);
  // Undo takes the Hard back.
  expect((await l.me('/v1/review/undo', 'POST')).status).toBe(200);
  expect(await l.row(e2.card.id)).toMatchObject({ stage: 2, hard: false, misses: 0 });
  // A new word of an extra round can be swiped, past the cap.
  expect((await l.swipe(n1.card.id, 'got_it')).status).toBe(200);

  // And it goes on: round after round, never empty.
  await l.doAll({ ...extra!, items: items.filter((i) => i.card.id !== e1.card.id && i.card.id !== n1.card.id) });
  for (let k = 0; k < 6; k++) {
    const r = await l.next();
    expect(r.items.length).toBeGreaterThan(0);
    expect(r.canContinue).toBe(true);
    await l.doAll(r);
  }
  expect(await json(l.me('/v1/review/home'))).toMatchObject({ canContinue: true });
}, 120_000);

test('an extra round with no new word left is all early reviews; when every word was met today, today\'s words come again', async () => {
  const l = await learner('some_basics', 'A2');
  await waitingWords(l.sub, 14, 3);
  await l.doAll(await l.round());
  // No new word is ready (stands for: the plan is used up).
  await db.execute(sql`update cards set removed_at = now() where planted_at is null and stage = 0 and deck_id in (select id from decks where user_id = ${l.sub})`);
  await db.execute(sql`update decks set removed_at = now() where user_id = ${l.sub} and status <> 'ready'`);
  const isEarly = (i: Item) => i.kind === 'card' && i.practice === true;
  let extra: Round | null = null;
  for (let k = 0; k < 20 && !extra; k++) {
    const r = await l.next();
    expect(r.items.length).toBeGreaterThan(0);
    if (r.items.some(isEarly)) extra = r;
    else await l.doAll(r);
  }
  // The early reviews: the three words that wait, the nearest day first. Today's five words are not early reviews.
  // Item 128 (2026-12-09): they fill the round that is short of 10, next to the practice that is left in it (it was: a
  // round of their own, after a round of 3 practice items).
  expect(extra!.items.filter(isEarly).map((i) => i.card.word)).toEqual(['word 1-14', 'word 1-15', 'word 1-16']);
  expect(extra!.items.filter((i) => !isEarly(i)).every((i) => i.kind === 'check' && /^word 1-[1-5]$/.test(i.card.word))).toBe(true);
  await l.doAll(extra!);
  // Nothing else is left: the words met today come again, the nearest day first (today's seeds are due tomorrow).
  const again = await l.next();
  expect(again.items.length).toBe(8);
  expect(again.items.every(isEarly)).toBe(true);
  expect(again.items.slice(0, 5).map((i) => i.card.word).sort()).toEqual(['word 1-1', 'word 1-2', 'word 1-3', 'word 1-4', 'word 1-5']);
  expect(again.canContinue).toBe(true);
  // Got it changes nothing, again.
  const rows = await l.events();
  await l.doAll(again);
  expect(await l.events()).toBe(rows);
  expect((await l.next()).items.length).toBe(8);
}, 120_000);
