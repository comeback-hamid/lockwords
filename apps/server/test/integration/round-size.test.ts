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
import { inlineWordPictureJobs } from '../../src/decks/word-pictures.js';
import { MIN_ITEMS } from '../../src/review/round.js';
import { inlineSpareJobs } from '../../src/review/spare.js';
import { readTemplates } from '../../src/plan/template.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Item 128 (Hamid, 2026-12-09: "every round has at least 10 cards"; he saw the round card after 2 or 3 swipes), on the
// real database. A round the learner starts has at least 10 items while they have enough words (docs/product.md 7.2).
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-size-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));
writeFileSync(`${dir}/en-b1-b2.json`, JSON.stringify(makeTemplate('en-b1-b2', 6, 20)));

const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const cards = createCardsStore(db);
const deps: PlanDeps = { plan, pictures, sheetMaker: fixtureSheetMaker(), templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };

const spareJobs = inlineSpareJobs({ plan, cards, contentMaker: fixtureContentMaker, checkMaker: fixtureQuickCheckMaker, wordPictures: inlineWordPictureJobs({ pictures, sheetMaker: fixtureSheetMaker() }) });

const DAY = 86_400_000;
const START = new Date('2026-12-02T10:00:00Z');
let now = START;
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string, v3: boolean) => Promise<Call>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), spareJobs, widget: createWidgetStore(db), useItJudge: fixtureUseItJudge, reviewNow: () => now });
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
  // Does every item of a round like the app: Got it on a card, the right answer on a check, and the practice check
  // that a swipe puts later in the round (`practiceLater`) too. `pick`: another swipe for some cards.
  const doAll = async (r: Round, pick: (i: Item) => string = () => 'got_it') => {
    for (const i of r.items) {
      const res = await (i.kind === 'check' ? right(i) : swipe(i.card.id, pick(i)));
      expect(res.status).toBe(200);
      const later = i.kind === 'card' ? ((await res.json()) as { practiceLater?: Item }).practiceLater : undefined;
      if (later) expect((await right(later)).status).toBe(200);
    }
  };
  const row = async (id: string) => (await db.execute(sql`select stage, hard, misses, extract(epoch from due_at)::float8 * 1000 as due from cards where id = ${id}`)).rows[0] as { stage: number; hard: boolean; misses: number; due: number };
  const events = async () => (await db.execute(sql`select count(*)::int as n from review_events where user_id = ${sub} and undone_at is null`)).rows[0]!.n as number;
  return { sub, me, round, next, swipe, right, doAll, row, events };
}

// Words of the first deck that the learner met on an earlier day and that are not due yet: the first is due in 2 days,
// the next in 3 days, and so on.
async function waitingWords(sub: string, from: number, count: number) {
  for (let k = 0; k < count; k++) {
    const due = new Date(START.getTime() + (2 + k) * DAY);
    await db.execute(sql`update cards set stage = 2, planted_at = ${new Date(START.getTime() - 9 * DAY)}, last_reviewed_at = ${new Date(START.getTime() - 5 * DAY)}, due_at = ${due} where word = ${`word 1-${from + k}`} and deck_id in (select id from decks where user_id = ${sub})`);
  }
}


const isNew = (i: Item) => i.kind === 'card' && !i.practice && i.card.planted === false;
const isEarly = (i: Item) => i.kind === 'card' && i.practice === true;

test('round after round, every next round has at least 10 items: when practice runs short, early reviews and new words fill it', async () => {
  const l = await learner('some_basics', 'A2');
  await waitingWords(l.sub, 14, 7);
  await l.doAll(await l.round());
  const sizes: number[] = [];
  for (let k = 0; k < 14; k++) {
    const r = await l.next();
    sizes.push(r.items.length);
    expect(new Set(r.items.map((i) => (i.kind === 'check' ? `check:${i.check!.id}` : `card:${i.card.id}`))).size).toBe(r.items.length); // no item twice
    expect((await l.next()).items.map((i) => i.card.id)).toEqual(r.items.map((i) => i.card.id)); // asked again: the same round
    await l.doAll(r);
  }
  expect(sizes.filter((n) => n < MIN_ITEMS), sizes.join(' ')).toEqual([]);
}, 180_000);

test('a short round is filled like an extra round: early reviews and new words in turns, never a word that is in the round already', async () => {
  const l = await learner('some_basics', 'A2');
  await waitingWords(l.sub, 14, 7);
  await l.doAll(await l.round());
  // Round after round until practice no longer fills a round: the first round with practice and an early review.
  let filled: Round | null = null;
  for (let k = 0; k < 14 && !filled; k++) {
    const r = await l.next();
    if (r.items.some((i) => i.kind === 'check') && r.items.some(isEarly)) filled = r;
    else await l.doAll(r);
  }
  expect(filled).not.toBeNull();
  expect(filled!.items.length).toBeGreaterThanOrEqual(MIN_ITEMS);
  // The early reviews: words that wait, the nearest day first, and never a word whose practice is in this round.
  const early = filled!.items.filter(isEarly).map((i) => i.card.word);
  const waits = ['word 1-14', 'word 1-15', 'word 1-16', 'word 1-17', 'word 1-18', 'word 1-19', 'word 1-20'];
  const practiced = filled!.items.filter((i) => i.kind === 'check').map((i) => i.card.word);
  expect(early).toEqual(waits.filter((w) => early.includes(w)));
  expect(early.filter((w) => practiced.includes(w))).toEqual([]);
  // Every item can be done: an early review that is right changes nothing, a new word past the cap is planted.
  await l.doAll(filled!);
  expect((await l.next()).items.length).toBeGreaterThanOrEqual(MIN_ITEMS);
}, 180_000);

test('spare words that come after today\'s round was done are not a round of 2: the next round holds them and has 10 items', async () => {
  const l = await learner('some_basics', 'A2', { wordsPerDay: 10 });
  // Day 1 is done; day 2: yesterday's seeds are due, and 10 new words.
  await l.doAll(await l.round());
  now = new Date(START.getTime() + DAY);
  const today = await l.round();
  expect(today.items.length).toBeGreaterThanOrEqual(MIN_ITEMS);
  const fresh = today.items.filter(isNew);
  await l.doAll(today, (i) => (fresh.indexOf(i) >= 0 && fresh.indexOf(i) < 2 ? 'too_easy' : 'got_it'));
  await spareJobs.idle?.();
  // The cause: the two spare words are new words of today's own round, which was done. Alone they are a round of 2.
  const left = await l.round();
  const spares = left.items.filter(isNew).map((i) => i.card.id);
  expect(spares).toHaveLength(2);
  expect(left.items).toHaveLength(2);
  // "Continue": a full round, not the 2 spare words alone. Today's own round is over now, so its new words come
  // through the next rounds: the spare words first (a round that is full of words that come back has no room for them).
  const next = await l.next();
  expect(next.items.length).toBeGreaterThanOrEqual(MIN_ITEMS);
  expect((await l.next()).items.map((i) => i.card.id)).toEqual(next.items.map((i) => i.card.id)); // asked again: the same round
  expect((await l.round()).items.filter(isNew)).toEqual([]);
  let round = next;
  for (let k = 0; k < 2 && !round.items.some((i) => spares.includes(i.card.id)); k++) {
    await l.doAll(round);
    round = await l.next();
    expect(round.items.length).toBeGreaterThanOrEqual(MIN_ITEMS);
  }
  expect(round.items.filter(isNew).slice(0, 2).map((i) => i.card.id).sort()).toEqual([...spares].sort());
}, 180_000);

test('a day\'s own round that was not started keeps the day\'s number of new words: "Continue" gives it as it is', async () => {
  const l = await learner('some_basics', 'A2'); // 5 words a day, day 1: 5 new words and the first round's 2 checks
  const today = await l.round();
  expect(today.items.filter(isNew)).toHaveLength(5);
  const next = await l.next();
  expect(next.items.map((i) => i.card.id)).toEqual(today.items.map((i) => i.card.id));
}, 60_000);

test('a learner with only a few words gets what there is, in one round', async () => {
  const l = await learner('some_basics', 'A2');
  await waitingWords(l.sub, 14, 2);
  await l.doAll(await l.round());
  // No new word is ready (stands for: a tiny plan that is used up).
  await db.execute(sql`update cards set removed_at = now() where planted_at is null and stage = 0 and deck_id in (select id from decks where user_id = ${l.sub})`);
  await db.execute(sql`update decks set removed_at = now() where user_id = ${l.sub} and status <> 'ready'`);
  // 7 words in all. No round is empty, and a round never holds a word twice as a card.
  for (let k = 0; k < 8; k++) {
    const r = await l.next();
    expect(r.items.length).toBeGreaterThan(0);
    const cardsIn = r.items.filter((i) => i.kind === 'card').map((i) => i.card.id);
    expect(new Set(cardsIn).size).toBe(cardsIn.length);
    await l.doAll(r);
  }
}, 120_000);
