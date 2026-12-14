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
import { inlineWordPictureJobs } from '../../src/decks/word-pictures.js';
import { loadEnv } from '../../src/env.js';
import { fixtureSheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { inlineSpareJobs } from '../../src/review/spare.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Round 5 of V2 on the real database (docs/v2/round-5.md D): every word swiped Got it or Hard comes back once in the next round.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-come-back-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));

const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const cards = createCardsStore(db);
const sheetMaker = fixtureSheetMaker();
const deps: PlanDeps = { plan, pictures, sheetMaker, templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };
const wordPictures = inlineWordPictureJobs({ pictures, sheetMaker });
const inlineSpares = inlineSpareJobs({ plan, cards, contentMaker: fixtureContentMaker, checkMaker: fixtureQuickCheckMaker, wordPictures });
// The spare's card, then its picture.
const spareJobs = { ...inlineSpares, idle: async () => (await inlineSpares.idle!(), wordPictures.idle!()) };

const START = new Date('2026-12-02T10:00:00Z');
let now = START;
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), spareJobs, widget: createWidgetStore(db), reviewNow: () => now });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
beforeEach(() => {
  now = START;
});
afterAll(() => pool.end());

type Card = { id: string; deckId: string; word: string; stage: number };
type Check = { id: string; cardId: string; type: 'gap' | 'meaning'; prompt: string; word?: string; options: string[]; answer: number; optionsIn: string };
type Item = { kind: 'card' | 'check'; card: Card; check?: Check; practice?: boolean };
type Round = { items: Item[]; canLearnMore: boolean; canContinue: boolean; newWordsDone?: boolean; wordsMaking?: boolean; cards: Card[] };
type Plan = { learnedWords: number; decks: { id: string; title: string; state: string; wordCount: number }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
const shape = (r: Round) => r.items.map((i) => (i.kind === 'check' ? `${i.practice ? 'p' : ''}?${i.card.word}:${i.check!.type}` : `${i.practice ? 'p:' : ''}${i.card.word}`));
const tick = () => (now = new Date(now.getTime() + 1000));

// A learner with a fresh plan: 6 decks of 20 words, the first three ready.
async function learner(wordsPerDay: number) {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', { ...profile, wordsPerDay })).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const decks = (await json<Plan>(me('/v1/plan'))).decks;
  const round = () => json<Round>(me('/v1/review'));
  const swipe = (id: string, direction: string) => (tick(), me(`/v1/cards/${id}/swipe`, 'POST', { direction }));
  const answer = (id: string, choice: number | null) => (tick(), me(`/v1/checks/${id}/answer`, 'POST', { choice }));
  const deckCards = async (at: number) => (await json<{ cards: Card[] }>(me(`/v1/decks/${decks[at]!.id}`))).cards;
  const row = async (id: string) => (await db.execute(sql`select stage, known, hard, removed_at is not null as removed from cards where id = ${id}`)).rows[0];
  const events = async () => (await db.execute(sql`select kind from review_events where user_id = ${sub} and undone_at is null order by created_at`)).rows.map((r) => r.kind);
  return { sub, me, decks, round, swipe, answer, deckCards, row, events };
}

const next = (l: { me: Call }) => json<Round>(l.me('/v1/review/next', 'POST'));
const wrongOf = (check: Check) => (check.answer + 1) % check.options.length;
// The first round of a learner with 5 words a day: w1 to w3 Got it, w2's check right, w4 Hard, w5 Got it, w4's check skipped.
async function firstRoundDone(l: Awaited<ReturnType<typeof learner>>) {
  const first = await l.round();
  const [c1, c2, c3, k1, c4, c5, k2] = first.items as [Item, Item, Item, Item, Item, Item, Item];
  for (const c of [c1, c2, c3]) await l.swipe(c.card.id, 'got_it');
  await l.answer(k1.check!.id, k1.check!.answer);
  await l.swipe(c4.card.id, 'hard');
  await l.swipe(c5.card.id, 'got_it');
  await l.answer(k2.check!.id, null);
  return first;
}


test('the next round: Hard words first as their card (their check later), then Got it words as a check, then the new words', async () => {
  const l = await learner(5);
  await firstRoundDone(l);
  const second = await next(l);
  // w4 was Hard: its card again first, and its meaning check (gap was used today) at least 3 items later.
  // w1, w3, w5 were Got it: a check of the type of their stage. w2 had its meaning check in the first round: gap.
  // Build 12 (102): the practice is mixed in between the word cards, never two practice items next to each other.
  expect(shape(second)).toEqual(['p:word 1-4', 'p?word 1-1:meaning', 'word 1-6', 'p?word 1-2:gap', 'word 1-7', 'p?word 1-3:meaning', 'word 1-8', 'p?word 1-5:meaning', 'word 1-9', 'p?word 1-4:meaning', 'word 1-10']);
  expect(second.canContinue).toBe(true);
  expect(shape(await next(l))).toEqual(shape(second)); // asked again: the same round
}, 60_000);

test('a word card shown again is practice: Hard is a Hard, Got it and Too easy change nothing, never 409; Hard brings it back once more', async () => {
  const l = await learner(5);
  await firstRoundDone(l);
  const second = await next(l);
  const p4 = second.items[0]!;
  expect(p4).toMatchObject({ kind: 'card', practice: true });
  const w4 = await l.row(p4.card.id);
  const before = (await l.events()).length;
  const res = await l.swipe(p4.card.id, 'got_it');
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ id: p4.card.id, stage: w4!.stage, known: false, backInDays: null });
  expect(await l.row(p4.card.id)).toEqual(w4);
  expect(await l.events()).toHaveLength(before);
  expect(shape(await next(l))[0]).toBe('p?word 1-1:meaning'); // done: not in the round any more
  // Undo takes it back: the card is in its place again.
  const undone = await l.me('/v1/review/undo', 'POST');
  expect(undone.status).toBe(200);
  expect(await undone.json()).not.toHaveProperty('check');
  expect(shape(await next(l))).toEqual(shape(second));
  // Hard: the same as a Hard swipe.
  const hard = await l.swipe(p4.card.id, 'hard');
  expect(hard.status).toBe(200);
  expect(await hard.json()).toMatchObject({ stage: 0, hard: true, backInDays: 1 }); // item 107: Hard keeps the stage
  expect((await l.events()).slice(-1)).toEqual(['hard']);
  // A second send changes nothing.
  expect((await l.swipe(p4.card.id, 'hard')).status).toBe(409);
  expect((await l.events()).filter((k) => k === 'hard')).toHaveLength(2);
  // Undo gives the stage back and the card is in its place again; Hard once more.
  expect((await l.me('/v1/review/undo', 'POST')).status).toBe(200);
  expect(shape(await next(l))).toEqual(shape(second));
  expect((await l.swipe(p4.card.id, 'hard')).status).toBe(200);
  // Do the rest of the round (Got it on new words, every check right).
  for (const i of second.items.slice(1)) {
    if (i.kind === 'check') expect((await l.answer(i.check!.id, i.check!.answer)).status).toBe(200);
    else expect((await l.swipe(i.card.id, i.card.word === 'word 1-6' ? 'too_easy' : 'got_it')).status).toBe(200);
  }
  await spareJobs.idle!();
  // Round 3 (part G): the words swiped Got it in this round get their practice inside it, at its end.
  const rest = await next(l);
  expect(shape(rest)).toEqual(['p?word 1-7:meaning', 'p?word 1-8:meaning', 'p?word 1-9:meaning', 'p?word 1-10:meaning']);
  for (const i of rest.items) await l.answer(i.check!.id, i.check!.answer);
  const third = await next(l);
  // Back from round 2: w4 (its card swiped Hard: card again, no check left) and the new words swiped Got it (they had
  // their meaning check inside round 2: now gap). w1, w2, w3, w5 ended right: they do not come back. w6 was Too easy.
  // Build 12 (102): mixed in between the word cards.
  expect(shape(third).filter((w) => w.startsWith('p'))).toEqual(['p:word 1-4', 'p?word 1-7:gap', 'p?word 1-8:gap', 'p?word 1-9:gap', 'p?word 1-10:gap']);
  // Hamid, 2026-12-14: the spare word of w6 waits at the end of its deck (it came first before).
  expect(shape(third).filter((w) => !w.startsWith('p'))).toEqual(['word 1-11', 'word 1-12', 'word 1-13', 'word 1-14', 'word 1-15']);
  expect(shape(third)[0]).toBe('p:word 1-4');
  expect(third.items.every((i, at) => at === 0 || i.kind !== 'check' || third.items[at - 1]!.kind !== 'check')).toBe(true);
  expect(third.items.length).toBeLessThanOrEqual(15);
}, 90_000);

test('a Got it word with no check type left comes back as its card; a word with a wrong practice answer comes back', async () => {
  const l = await learner(5);
  await firstRoundDone(l);
  const second = await next(l);
  // w2 had meaning (first round) and now gap: both used. Answer it wrong: it is Hard now and comes back as its card.
  for (const i of second.items) {
    if (i.kind === 'check') expect((await l.answer(i.check!.id, i.card.word === 'word 1-2' ? wrongOf(i.check!) : i.check!.answer)).status).toBe(200);
    else expect((await l.swipe(i.card.id, 'got_it')).status).toBe(200);
  }
  for (const i of (await next(l)).items) await l.answer(i.check!.id, i.check!.answer); // the part G checks of round 2
  const third = await next(l);
  expect(shape(third)[0]).toBe('p:word 1-2');
  expect(shape(third)).not.toContain('p?word 1-2:meaning');
  expect(shape(third)).not.toContain('p?word 1-2:gap');
}, 90_000);

test('the next round holds at most 15 items: the words that come back are all in, new words fill the rest', async () => {
  const l = await learner(10);
  const first = await l.round();
  let n = 0;
  for (const i of first.items) {
    if (i.kind === 'check') expect((await l.answer(i.check!.id, i.check!.answer)).status).toBe(200);
    else expect((await l.swipe(i.card.id, n++ < 3 ? 'hard' : 'got_it')).status).toBe(200);
  }
  const second = await next(l);
  expect(second.items).toHaveLength(15);
  // The 3 Hard words as cards, before the 5 new words; the 7 Got it words as checks. No room for the Hard checks.
  // Build 12 (102): the checks are mixed in, one between every two word cards.
  const cards = second.items.filter((i) => i.kind === 'card'), checks = second.items.filter((i) => i.kind === 'check');
  expect(cards.map((i) => !!i.practice)).toEqual([true, true, true, false, false, false, false, false]);
  expect(checks).toHaveLength(7);
  expect(checks.every((i) => i.practice)).toBe(true);
  expect(second.items.map((i) => i.kind)).toEqual(Array.from({ length: 15 }, (_, at) => (at % 2 ? 'check' : 'card')));
  expect(new Set([...cards.slice(0, 3), ...checks].map((i) => i.card.id)).size).toBe(10);
}, 90_000);
