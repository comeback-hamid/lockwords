import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createDecksStore } from '../../src/db/decks.js';
import { createKaiStore } from '../../src/db/kai.js';
import { createPicturesStore } from '../../src/db/pictures.js';
import { createLearnerPlanStore } from '../../src/db/plan.js';
import { createPlanChangeStore } from '../../src/db/plan-changes.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createProfileViewStore } from '../../src/profile/store.js';
import { createUsersStore } from '../../src/db/users.js';
import { createWidgetStore } from '../../src/db/widget.js';
import { createRandomWordsStore } from '../../src/decks/random-words.js';
import { inlineWordPictureJobs } from '../../src/decks/word-pictures.js';
import { loadEnv } from '../../src/env.js';
import { MAX_PLAN_CHANGES_PER_DAY } from '../../src/kai/abilities/plan.js';
import { createPlanChanges, inlinePlanChangeJobs, type PlanChangeDeps } from '../../src/kai/plan-change.js';
import { fixturePlanChanger } from '../../src/llm/change-plan.js';
import { fixtureSheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureDeckMaker } from '../../src/llm/fixture.js';
import { fixtureKaiChat, type KaiContext } from '../../src/llm/kai-chat.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker, type CardContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { inlineSpareJobs } from '../../src/review/spare.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// The code review of V2 (docs/v2/code-review.md): one learner never reaches another's data, and nothing a learner
// does can make the server call a model again and again.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-safety-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));

const START = new Date('2026-12-02T10:00:00Z');
let now = START;
// Every call of the card-content model is counted, by deck title. `failFor`: decks whose content call fails.
let contentCalls: string[] = [];
let failFor = new Set<string>();
const contentMaker: CardContentMaker = {
  content: async (learner, deck, words) => {
    contentCalls.push(deck.title);
    if (failFor.has(deck.title) || words.some((w) => failFor.has(w.text))) throw new Error('model down');
    return fixtureContentMaker.content(learner, deck, words);
  },
};
const plan = createLearnerPlanStore(db, () => now);
const pictures = createPicturesStore(db);
const cards = createCardsStore(db);
const sheetMaker = fixtureSheetMaker();
const deps: PlanDeps = { plan, pictures, sheetMaker, templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker };
const planJobs = inlinePlanJobs(deps);
const wordPictures = inlineWordPictureJobs({ pictures, sheetMaker });
const spareJobs = inlineSpareJobs({ plan, cards, contentMaker, checkMaker: fixtureQuickCheckMaker, wordPictures });
const seen: KaiContext[] = [];

type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const changeDeps: PlanChangeDeps = { changes: createPlanChangeStore(db, () => now), plan, changer: fixturePlanChanger, planJobs };
  const app = createApp({
    keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, deckMaker: fixtureDeckMaker,
    learnerPlan: plan, planJobs, spareJobs, widget: createWidgetStore(db), reviewNow: () => now, profileView: createProfileViewStore(db),
    kai: createKaiStore(db, () => now), randomWords: createRandomWordsStore(db), kaiNow: () => now,
    kaiChat: { answer: (c, d) => (seen.push(c), fixtureKaiChat.answer(c, d)) },
    planChanges: createPlanChanges(changeDeps, inlinePlanChangeJobs(changeDeps)),
  });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
beforeEach(() => {
  now = START;
  contentCalls = [];
  failFor = new Set();
});
afterAll(() => pool.end());

type Card = { id: string; deckId: string; word: string; stage: number };
type Check = { id: string; cardId: string };
type Item = { kind: 'card' | 'check'; card: Card; check?: Check };
type Round = { items: Item[]; cards: Card[] };
type Plan = { decks: { id: string; title: string; state: string; wordCount: number }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
const tick = () => (now = new Date(now.getTime() + 1000));
// GET /v1/plan starts the preparing and does not wait for it: wait until it is done.
async function until(ok: () => Promise<boolean> | boolean) {
  const end = Date.now() + 15_000; // long: a busy Mac is slow, and a fast run never waits
  while (!(await ok()) && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
}
const stateOf = async (deckId: string) => (await db.execute(sql`select plan_state from decks where id = ${deckId}`)).rows[0]!.plan_state;

async function learner() {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const decks = (await json<Plan>(me('/v1/plan'))).decks;
  const deckCards = async (at: number) => (await json<{ cards: Card[] }>(me(`/v1/decks/${decks[at]!.id}`))).cards;
  const swipe = (id: string, direction: string) => (tick(), me(`/v1/cards/${id}/swipe`, 'POST', { direction }));
  return { sub, me, decks, deckCards, swipe };
}

test('a second learner reaches none of the first learner’s plan, decks, cards, checks or history: every route answers 404 or nothing', async () => {
  const a = await learner();
  const b = await learner(); // B has a plan too, so a 404 is about A's data, not about B having none
  const round = await json<Round>(a.me('/v1/review'));
  const card = round.items.find((i) => i.kind === 'card')!.card;
  const check = round.items.find((i) => i.kind === 'check')?.check ?? { id: (await db.execute(sql`select q.id from quick_checks q where q.card_id = ${card.id} limit 1`)).rows[0]!.id as string };
  const skeleton = a.decks.find((d) => d.state === 'skeleton')!;
  const before = await db.execute(sql`select stage, known, hard, removed_at from cards where id = ${card.id}`);

  // Read
  expect((await b.me(`/v1/decks/${a.decks[0]!.id}`)).status).toBe(404);
  expect((await b.me(`/v1/decks/${skeleton.id}`)).status).toBe(404);
  expect((await b.me(`/v1/cards/${card.id}`)).status).toBe(404);
  expect((await json<Round>(b.me(`/v1/review?deckId=${a.decks[0]!.id}`))).items).toEqual([]);
  expect((await json<Round>(b.me(`/v1/review?first=${card.id}`))).items.some((i) => i.card.id === card.id)).toBe(false);
  // Change
  expect((await b.me(`/v1/cards/${card.id}/swipe`, 'POST', { direction: 'got_it' })).status).toBe(404);
  expect((await b.me(`/v1/cards/${card.id}/swipe`, 'POST', { direction: 'too_easy' })).status).toBe(404);
  expect((await b.me(`/v1/checks/${check.id}/answer`, 'POST', { choice: 0 })).status).toBe(404);
  expect((await b.me(`/v1/checks/${check.id}/answer`, 'POST', { choice: null })).status).toBe(404);
  expect((await b.me(`/v1/plan/decks/${skeleton.id}`, 'DELETE')).status).toBe(404);
  expect((await b.me(`/v1/decks/${skeleton.id}`, 'DELETE')).status).toBe(404);
  expect((await b.me(`/v1/cards/${card.id}`, 'DELETE')).status).toBe(404);
  expect((await b.me(`/v1/decks/${skeleton.id}/generate`, 'POST')).status).toBe(404);
  // B's order may not name A's decks.
  expect((await b.me('/v1/plan/order', 'PUT', { deckIds: a.decks.map((d) => d.id) })).status).toBe(400);
  const mixed = b.decks.map((d) => d.id);
  mixed[mixed.length - 1] = a.decks.at(-1)!.id;
  expect((await b.me('/v1/plan/order', 'PUT', { deckIds: mixed })).status).toBe(400);

  // A swipes; B's undo takes back nothing of A's.
  expect((await a.swipe(card.id, 'got_it')).status).toBe(200);
  expect((await b.me('/v1/review/undo', 'POST')).status).toBe(409);
  // B's memory and plan count none of A's words.
  expect(await json<{ learnedWords: number }>(b.me('/v1/plan'))).toMatchObject({ learnedWords: 0 });
  const memory = await json<Record<string, unknown>>(b.me('/v1/memory'));
  expect(JSON.stringify(memory)).not.toContain(card.id);

  // A's data is as A left it: A's deck still there, A's card moved only by A's own swipe.
  expect((await a.me(`/v1/decks/${skeleton.id}`)).status).toBe(200);
  expect((await db.execute(sql`select count(*)::int as n from cards where deck_id = ${skeleton.id} and removed_at is null`)).rows[0]).toEqual({ n: 20 });
  expect((await db.execute(sql`select stage, planted_at is not null as planted from cards where id = ${card.id}`)).rows[0]).toEqual({ stage: 0, planted: true }); // item 107: planted as a seed
  expect(before.rows[0]).toMatchObject({ stage: 0, removed_at: null });
});

test('the V1 "generate a deck" route never fills a deck of the plan: no second set of cards, no ready skeleton', async () => {
  const a = await learner();
  const skeleton = a.decks.find((d) => d.state === 'skeleton')!;
  const res = await a.me(`/v1/decks/${skeleton.id}/generate`, 'POST');
  expect(res.status).toBe(502);
  expect((await db.execute(sql`select status, plan_state from decks where id = ${skeleton.id}`)).rows[0]).toEqual({ status: 'proposed', plan_state: 'skeleton' });
  expect((await db.execute(sql`select count(*)::int as n from cards where deck_id = ${skeleton.id}`)).rows[0]).toEqual({ n: 20 });
});

test('Too easy, Undo, Too easy again, many times: the same spare card comes back; its content is made once', async () => {
  const a = await learner();
  const round = await json<Round>(a.me('/v1/review'));
  const card = round.items.find((i) => i.kind === 'card')!.card;
  const spares = async () => (await db.execute(sql`select spares from decks where id = ${card.deckId}`)).rows[0]!.spares as { text: string }[];
  const sparesBefore = (await spares()).length;
  contentCalls = [];

  const first = await json<{ replacement: { id: string; word: string } }>(a.swipe(card.id, 'too_easy'));
  await spareJobs.idle!();
  expect(contentCalls).toHaveLength(1);
  for (let i = 0; i < 5; i++) {
    expect((await a.me('/v1/review/undo', 'POST')).status).toBe(200);
    expect((await spares()).length).toBe(sparesBefore); // the spare word is back with the deck
    const again = await json<{ replacement: { id: string; word: string } }>(a.swipe(card.id, 'too_easy'));
    expect(again.replacement).toEqual(first.replacement);
    await spareJobs.idle!();
  }
  expect(contentCalls).toHaveLength(1);
  expect((await spares()).length).toBe(sparesBefore - 1);
  expect((await db.execute(sql`select count(*)::int as n from cards where replaces_card_id = ${card.id}`)).rows[0]).toEqual({ n: 1 });
  expect((await db.execute(sql`select removed_at is null as live, translation <> '' as made from cards where id = ${first.replacement.id}`)).rows[0]).toEqual({ live: true, made: true });
});

test('a deck whose preparation fails is tried again after a pause, not on every look at the plan', async () => {
  failFor = new Set(['Deck 3']);
  const a = await learner();
  const deck3 = a.decks.find((d) => d.title === 'Deck 3')!;
  expect(deck3.state).toBe('skeleton');
  const tries = () => contentCalls.filter((t) => t === 'Deck 3').length;
  const afterFirst = tries();
  expect(afterFirst).toBe(2); // one try = the call and one more
  for (let i = 0; i < 5; i++) await a.me('/v1/plan');
  await a.me('/v1/review');
  await a.me('/v1/review/home');
  await new Promise((r) => setTimeout(r, 200));
  expect(tries()).toBe(afterFirst);

  // Ten minutes later it is tried again, and works.
  failFor = new Set();
  now = new Date(now.getTime() + 11 * 60_000);
  await a.me('/v1/plan');
  await until(async () => (await stateOf(deck3.id)) === 'ready');
  expect(tries()).toBe(afterFirst + 1);
  expect(await stateOf(deck3.id)).toBe('ready');
});

test('a deck left "preparing" by a job that died is prepared again; one that is being prepared now is not taken twice', async () => {
  const a = await learner();
  const deck = a.decks.find((d) => d.title === 'Deck 3')!;
  await db.execute(sql`update decks set plan_state = 'skeleton', status = 'proposed' where id = ${deck.id}`);
  await db.execute(sql`update decks set plan_state = 'preparing', prepare_started_at = ${new Date(now.getTime() - 60_000).toISOString()} where id = ${deck.id}`);
  contentCalls = [];
  await a.me('/v1/plan');
  await new Promise((r) => setTimeout(r, 200));
  expect(contentCalls).toEqual([]); // a job started a minute ago may still be running

  await db.execute(sql`update decks set prepare_started_at = ${new Date(now.getTime() - 20 * 60_000).toISOString()} where id = ${deck.id}`);
  await a.me('/v1/plan');
  await until(async () => (await stateOf(deck.id)) === 'ready');
  expect(contentCalls).toEqual(['Deck 3']);
  expect(await stateOf(deck.id)).toBe('ready');
});

test('a spare word whose card keeps failing is tried again at most every half hour, not on every round', async () => {
  const a = await learner();
  const round = await json<Round>(a.me('/v1/review'));
  const card = round.items.find((i) => i.kind === 'card')!.card;
  const [spare] = (await db.execute(sql`select spares from decks where id = ${card.deckId}`)).rows[0]!.spares as { text: string }[];
  failFor = new Set([spare!.text]);
  const made = await json<{ replacement: { id: string } }>(a.swipe(card.id, 'too_easy'));
  await spareJobs.idle!();
  const tries = () => contentCalls.filter((t) => t === a.decks[0]!.title).length;
  const first = tries();
  // Older than five minutes: the next rounds try it again, but only once.
  await db.execute(sql`update cards set created_at = now() - interval '10 minutes' where id = ${made.replacement.id}`);
  for (let i = 0; i < 4; i++) {
    await a.me('/v1/review');
    await spareJobs.idle!();
  }
  expect(tries()).toBe(first + 2); // one more try (the call and one more), not four
  // Half an hour later: once more.
  await db.execute(sql`update cards set prepare_tried_at = now() - interval '31 minutes' where id = ${made.replacement.id}`);
  failFor = new Set();
  await a.me('/v1/review');
  await spareJobs.idle!();
  expect((await db.execute(sql`select translation <> '' as made from cards where id = ${made.replacement.id}`)).rows[0]).toEqual({ made: true });
});

test(`Kai changes a plan at most ${MAX_PLAN_CHANGES_PER_DAY} times a day`, async () => {
  const a = await learner();
  const say = (text: string) => json<{ messages: { planChange?: { state: string } }[] }>(a.me('/v1/kai/chat/turns', 'POST', { text }));
  // Ten changes asked for in the last 24 hours (all ended).
  for (let i = 0; i < MAX_PLAN_CHANGES_PER_DAY; i++)
    await db.execute(sql`insert into plan_changes (user_id, request, state, created_at) values (${a.sub}, 'x', 'failed', ${new Date(now.getTime() - (i + 1) * 60 * 60_000).toISOString()})`);
  const turn = await say('make it harder');
  expect(turn.messages.some((m) => m.planChange)).toBe(false);
  expect(seen.at(-1)!.plan).toMatchObject({ limitReached: true });
  // A day after the oldest of them (ten hours ago), one change is free again.
  now = new Date(now.getTime() + 14 * 60 * 60_000 + 1000);
  const later = await say('make it harder');
  expect(later.messages.some((m) => m.planChange)).toBe(true);
});

test('the same swipe sent twice at the same moment is saved once; the second gets 409', async () => {
  const a = await learner();
  const card = (await json<Round>(a.me('/v1/review'))).items.find((i) => i.kind === 'card')!.card;
  tick();
  const [one, two] = await Promise.all([a.me(`/v1/cards/${card.id}/swipe`, 'POST', { direction: 'got_it' }), a.me(`/v1/cards/${card.id}/swipe`, 'POST', { direction: 'got_it' })]);
  expect([one.status, two.status].sort()).toEqual([200, 409]);
  expect((await db.execute(sql`select count(*)::int as n from review_events where card_id = ${card.id} and undone_at is null`)).rows[0]).toEqual({ n: 1 });
});

test('two new words at once when one is left today: only one is saved', async () => {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  await me('/v1/profile', 'PUT', { ...profile, wordsPerDay: 5 });
  await me('/v1/plan', 'POST');
  const items = (await json<Round>(me('/v1/review'))).items.filter((i) => i.kind === 'card');
  for (const i of items.slice(0, 4)) expect((await (tick(), me(`/v1/cards/${i.card.id}/swipe`, 'POST', { direction: 'got_it' }))).status).toBe(200);
  // Two words not in today's round (the 6th and 7th of the first deck), both new, at the same moment.
  const [first] = (await json<Plan>(me('/v1/plan'))).decks;
  const deck = (await json<{ cards: Card[] }>(me(`/v1/decks/${first!.id}`))).cards.filter((c) => c.stage === 0 && !items.slice(0, 4).some((i) => i.card.id === c.id));
  tick();
  const res = await Promise.all(deck.slice(0, 2).map((c) => me(`/v1/cards/${c.id}/swipe`, 'POST', { direction: 'got_it' })));
  expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
});

test('two Undo taps at once take back two rows, never one row twice (the spare word goes back once)', async () => {
  const a = await learner();
  const [x, y] = (await json<Round>(a.me('/v1/review'))).items.filter((i) => i.kind === 'card').map((i) => i.card);
  const spares = async () => ((await db.execute(sql`select spares from decks where id = ${x!.deckId}`)).rows[0]!.spares as unknown[]).length;
  expect((await a.swipe(x!.id, 'got_it')).status).toBe(200);
  expect((await a.swipe(y!.id, 'too_easy')).status).toBe(200);
  await spareJobs.idle!();
  const before = await spares();
  const [u1, u2] = await Promise.all([a.me('/v1/review/undo', 'POST'), a.me('/v1/review/undo', 'POST')]);
  // After an undo there is nothing more to take back: one is 200, the other 409.
  expect([u1.status, u2.status].sort()).toEqual([200, 409]);
  expect(await spares()).toBe(before + 1);
  expect((await db.execute(sql`select count(*)::int as n from review_events where card_id = ${y!.id} and undone_at is not null`)).rows[0]).toEqual({ n: 1 });
});

test('first round: Undo after a quick check that moved nothing takes back the answer, not the swipe before it', async () => {
  const a = await learner();
  const items = (await json<Round>(a.me('/v1/review'))).items;
  const at = items.findIndex((i) => i.kind === 'check');
  const check = items[at]!;
  for (const i of items.slice(0, at)) expect((await a.swipe(i.card.id, 'got_it')).status).toBe(200);
  expect(items.slice(0, at).some((i) => i.card.id === check.card.id)).toBe(true); // its card was swiped just before
  tick();
  expect((await a.me(`/v1/checks/${check.check!.id}/answer`, 'POST', { choice: 0 })).status).toBe(200);
  const stageNow = (await db.execute(sql`select stage from cards where id = ${check.card.id}`)).rows[0];
  tick();
  const undone = await json<{ card: { id: string; stage: number }; check?: { id: string } }>(a.me('/v1/review/undo', 'POST'));
  expect(undone).toMatchObject({ card: { id: check.card.id }, check: { id: check.check!.id } });
  expect((await db.execute(sql`select stage from cards where id = ${check.card.id}`)).rows[0]).toEqual(stageNow); // the swipe is kept
  // The next Undo takes back the swipe before it.
  const last = items.slice(0, at).at(-1)!.card;
  expect(await json(a.me('/v1/review/undo', 'POST'))).toMatchObject({ card: { id: last.id, stage: 0 } });
});

test('a skipped check, then a swipe of the same word: Undo takes back the swipe', async () => {
  const a = await learner();
  const items = (await json<Round>(a.me('/v1/review'))).items;
  const check = items.find((i) => i.kind === 'check')!;
  tick();
  expect((await a.me(`/v1/checks/${check.check!.id}/answer`, 'POST', { choice: null })).status).toBe(200);
  const before = (await db.execute(sql`select stage from cards where id = ${check.card.id}`)).rows[0]!.stage as number;
  expect(before).toBe(0); // the first round's checks are of its new words
  expect((await a.swipe(check.card.id, 'got_it')).status).toBe(200);
  expect(await json(a.me('/v1/review/undo', 'POST'))).toMatchObject({ card: { id: check.card.id, stage: 0 } });
});

test('Undo of the only swipe of a deck: the deck is not "started" any more and can move', async () => {
  const a = await learner();
  const first = (await a.deckCards(0))[0]!;
  expect((await a.swipe(first.id, 'got_it')).status).toBe(200);
  expect((await json<{ decks: { started: boolean }[] }>(a.me('/v1/plan'))).decks[0]!.started).toBe(true);
  expect((await a.me('/v1/review/undo', 'POST')).status).toBe(200);
  expect((await db.execute(sql`select last_reviewed_at from cards where id = ${first.id}`)).rows[0]).toEqual({ last_reviewed_at: null });
  expect((await json<{ decks: { started: boolean }[] }>(a.me('/v1/plan'))).decks[0]!.started).toBe(false);
  const ids = a.decks.map((d) => d.id);
  expect((await a.me('/v1/plan/order', 'PUT', { deckIds: [ids[1], ids[0], ...ids.slice(2)] })).status).toBe(200);
});

test('learned words: a removed word does not count; a word moved by a good sentence does', async () => {
  const a = await learner();
  const [x, y] = (await json<Round>(a.me('/v1/review'))).items.filter((i) => i.kind === 'card').map((i) => i.card);
  expect((await a.swipe(x!.id, 'got_it')).status).toBe(200);
  expect((await a.swipe(y!.id, 'got_it')).status).toBe(200);
  expect((await json<{ learnedWords: number }>(a.me('/v1/plan'))).learnedWords).toBe(2);
  expect((await a.me(`/v1/cards/${x!.id}`, 'DELETE')).status).toBe(204);
  expect((await json<{ learnedWords: number }>(a.me('/v1/plan'))).learnedWords).toBe(1);
  // A new word moved by Use it (no Got it row): it was met, so it counts.
  await db.execute(sql`update cards set stage = 2 where id = (select id from cards where deck_id = ${x!.deckId} and stage = 0 and planted_at is null and removed_at is null order by position limit 1)`);
  expect((await json<{ learnedWords: number }>(a.me('/v1/plan'))).learnedWords).toBe(2);
});
