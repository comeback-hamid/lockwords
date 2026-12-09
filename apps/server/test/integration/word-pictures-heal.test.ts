import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { sql } from 'drizzle-orm';
import { PgBoss } from 'pg-boss';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createDecksStore } from '../../src/db/decks.js';
import { createPicturesStore } from '../../src/db/pictures.js';
import { createLearnerPlanStore, HEAL_PER_LOOK } from '../../src/db/plan.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { createQueuedWordPictureJobs, inlineWordPictureJobs, WORD_PICTURE_QUEUE } from '../../src/decks/word-pictures.js';
import { loadEnv } from '../../src/env.js';
import { fixtureSheetMaker, type SheetMaker } from '../../src/llm/deck-pictures.js';
import { fixturePlanTexts } from '../../src/llm/plan-texts.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// A card left with no picture heals by itself (2026-12-09), on the real database and the real queue: a word that took
// the place of a "Too easy" word, or that Kai swapped in, whose one image call failed. The image model is the stand-in.
vi.setConfig({ testTimeout: 60_000 }); // a whole plan is made in every test, on a Mac that other sessions use too
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-word-pictures-heal-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));

const good = fixtureSheetMaker();
let drawer: SheetMaker = good;
const sheetMaker: SheetMaker = { sheet: (items, grid) => drawer.sheet(items, grid) };
const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const wordPictures = inlineWordPictureJobs({ pictures, sheetMaker });
const deps: PlanDeps = { plan, pictures, sheetMaker, templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker, texts: fixturePlanTexts, wordPictures };
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;
const boss = new PgBoss(env.DATABASE_URL);
const queuedCards: string[] = []; // cards this file sent to the real queue: their jobs are deleted at the end

beforeAll(async () => {
  const t = await makeTestKeys();
  await boss.start();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards: createCardsStore(db), pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps) });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(async () => {
  await boss.stop();
  // A job left waiting for its next try must not be drawn by the worker of another test file.
  for (const cardId of queuedCards) await db.execute(sql`delete from pgboss.job where name = ${WORD_PICTURE_QUEUE} and data->>'cardId' = ${cardId}`);
  await pool.end();
});

const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
type Row = { id: string; deck_id: string };
// A learner with a plan: its first decks are ready, every card with its picture.
async function learner() {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBeLessThan(300);
  const ready = (await db.execute(sql`select c.id, c.deck_id from cards c join decks d on d.id = c.deck_id where d.user_id = ${sub} and d.plan_state = 'ready' order by d.position, c.position`)).rows as Row[];
  expect(ready.length).toBeGreaterThanOrEqual(40);
  expect((await db.execute(sql`select count(*)::int as n from cards where id = any(${sql`array[${sql.join(ready.map((c) => sql`${c.id}::uuid`), sql`, `)}]`}) and picture_id is null`)).rows).toEqual([{ n: 0 }]);
  return { sub, me, ready };
}
// A look at the plan starts the background work and does not wait for it: wait here until it shows.
const until = async (done: () => Promise<boolean> | boolean) => {
  for (const end = Date.now() + 30_000; Date.now() < end && !(await done()); ) await new Promise((r) => setTimeout(r, 50));
  await wordPictures.idle!();
};
const bare = (id: string) => db.execute(sql`update cards set picture_id = null where id = ${id}`);
const pictureOf = async (id: string) => (await db.execute(sql`select picture_id from cards where id = ${id}`)).rows[0]!.picture_id as string | null;

test('the cards to heal: a card with its content and no picture, in a ready plan deck whose own pictures are done; a few per look', async () => {
  const { sub, ready } = await learner();
  expect(await plan.wordsWithoutPicture(sub)).toEqual([]); // nothing is missing

  const firstDeck = ready[0]!.deck_id;
  const otherDeck = ready.find((c) => c.deck_id !== firstDeck)!.deck_id;
  const [swapped, known, removed, empty] = ready.filter((c) => c.deck_id === firstDeck).slice(2);
  for (const c of [swapped!, known!, removed!, empty!]) await bare(c.id);
  await db.execute(sql`update cards set known = true where id = ${known!.id}`); // "Too easy": never shown again
  await db.execute(sql`update cards set removed_at = now() where id = ${removed!.id}`);
  await db.execute(sql`update cards set translation = '' where id = ${empty!.id}`); // a spare word still being made
  expect(await plan.wordsWithoutPicture(sub)).toEqual([{ deckId: firstDeck, cardId: swapped!.id }]);
  expect(await plan.wordsWithoutPicture(crypto.randomUUID())).toEqual([]); // only the learner's own cards

  // A deck whose picture sheet failed or is being drawn is left to the deck's own retry.
  const inOther = ready.find((c) => c.deck_id === otherDeck)!;
  await bare(inOther.id);
  for (const status of ['failed', 'making', 'none']) {
    await db.execute(sql`update decks set pictures_status = ${status} where id = ${otherDeck}`);
    expect(await plan.wordsWithoutPicture(sub)).toEqual([{ deckId: firstDeck, cardId: swapped!.id }]);
  }
  await db.execute(sql`update decks set pictures_status = 'ready' where id = ${otherDeck}`);
  expect(await plan.wordsWithoutPicture(sub)).toEqual([{ deckId: firstDeck, cardId: swapped!.id }, { deckId: otherDeck, cardId: inOther.id }]);
  // A removed deck, and a "Random Words" deck (not a deck of the plan), are not looked at.
  await db.execute(sql`update decks set removed_at = now() where id = ${otherDeck}`);
  const random = crypto.randomUUID();
  await db.execute(sql`insert into decks (id, user_id, topic, title, reason, cefr, status, kind, pictures_status) values (${random}, ${sub}, 'Random Words 1', 'Random Words 1', 'r', 'A2', 'ready', 'random', 'ready')`);
  await db.execute(sql`insert into cards (deck_id, position, word, translation, example, example_translation) values (${random}, 0, 'w', 't', 'e', 'et')`);
  expect(await plan.wordsWithoutPicture(sub)).toEqual([{ deckId: firstDeck, cardId: swapped!.id }]);

  // Many cards with none: a few per look, in plan order.
  await db.execute(sql`update cards set picture_id = null where deck_id = ${firstDeck}`);
  const some = await plan.wordsWithoutPicture(sub);
  expect(some).toHaveLength(HEAL_PER_LOOK);
  expect(some.map((c) => c.cardId)).toEqual(ready.filter((c) => c.deck_id === firstDeck && ![known!.id, removed!.id, empty!.id].includes(c.id)).slice(0, HEAL_PER_LOOK).map((c) => c.id));
});

test('a look at the plan draws the picture of a card left with none; a "Too easy" card is left alone', async () => {
  const { me, ready } = await learner();
  const [swapped, known] = ready;
  await bare(swapped!.id);
  await bare(known!.id);
  await db.execute(sql`update cards set known = true where id = ${known!.id}`);
  expect((await me('/v1/plan')).status).toBe(200);
  await until(async () => (await pictureOf(swapped!.id)) !== null);
  expect(await pictureOf(swapped!.id)).toMatch(/^[0-9a-f-]{36}$/);
  expect(await pictureOf(known!.id)).toBeNull();
});

test('the image model is down on a look: nothing breaks, and the next look draws the picture', async () => {
  const { me, ready } = await learner();
  await bare(ready[0]!.id);
  let tries = 0;
  drawer = { sheet: () => (tries++, Promise.reject(new Error('image model answered 429'))) };
  expect((await me('/v1/plan')).status).toBe(200);
  await until(() => tries >= 2); // one try, one more
  expect(await pictureOf(ready[0]!.id)).toBeNull();
  drawer = good;
  expect((await me('/v1/plan')).status).toBe(200);
  await until(async () => (await pictureOf(ready[0]!.id)) !== null);
  expect(await pictureOf(ready[0]!.id)).not.toBeNull();
});

test('the real queue: a picture that failed waits for its next try; healing one card twice in the hour is one job, started after a wait', async () => {
  const { ready } = await learner();
  const [failed, healed] = ready;
  queuedCards.push(failed!.id, healed!.id);
  await bare(failed!.id);
  await bare(healed!.id);
  const jobs = await createQueuedWordPictureJobs(boss, { pictures, sheetMaker: { sheet: () => Promise.reject(new Error('image model answered 429')) } });
  const jobsOf = async (cardId: string) => (await db.execute(sql`select state::text as state, retry_count::int as tries from pgboss.job where name = ${WORD_PICTURE_QUEUE} and data->>'cardId' = ${cardId}`)).rows as { state: string; tries: number }[];

  await jobs.start(failed!.deck_id, failed!.id);
  await until(async () => (await jobsOf(failed!.id))[0]?.state === 'retry');
  expect(await jobsOf(failed!.id)).toEqual([{ state: 'retry', tries: 0 }]); // not "completed": the queue runs it again after a wait

  await jobs.heal!(healed!.deck_id, healed!.id);
  await jobs.heal!(healed!.deck_id, healed!.id); // a second look in the same hour
  const waiting = (await db.execute(sql`select state::text as state, retry_limit::int as tries, start_after > now() + interval '1 minute' as later from pgboss.job where name = ${WORD_PICTURE_QUEUE} and data->>'cardId' = ${healed!.id}`)).rows;
  expect(waiting).toEqual([{ state: 'created', tries: 0, later: true }]); // one job, started after a wait, and no try of the queue's own
});
