import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createDecksStore } from '../../src/db/decks.js';
import { createPicturesStore } from '../../src/db/pictures.js';
import { createLearnerPlanStore } from '../../src/db/plan.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { inlineWordPictureJobs } from '../../src/decks/word-pictures.js';
import { loadEnv } from '../../src/env.js';
import { fixtureSheetMaker } from '../../src/llm/deck-pictures.js';
import { fixturePlanTexts } from '../../src/llm/plan-texts.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { PICTURE_TRIES } from '../../src/plan/pictures.js';
import { readTemplates } from '../../src/plan/template.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Build 18, item 124 (Hamid, 2026-12-09, photo 7): a card of a ready deck had no picture on live. Two holes in the
// healing of 2026-12-09 left a card bare for ever:
// 1. A deck whose picture sheet failed in all its 8 runs (or whose last run died) is never drawn again, and its cards
//    were not healed either (healing looked only at decks whose pictures were "ready").
// 2. A deck that is not a deck of the plan (made with Kai: "Make my own deck") was never healed.
vi.setConfig({ testTimeout: 60_000 });
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-word-pictures-heal-b18-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));

const sheetMaker = fixtureSheetMaker();
const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const wordPictures = inlineWordPictureJobs({ pictures, sheetMaker });
const deps: PlanDeps = { plan, pictures, sheetMaker, templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker, texts: fixturePlanTexts, wordPictures };
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards: createCardsStore(db), pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps) });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(() => pool.end());

const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
type Row = { id: string; deck_id: string };
async function learner() {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBeLessThan(300);
  const ready = (await db.execute(sql`select c.id, c.deck_id from cards c join decks d on d.id = c.deck_id where d.user_id = ${sub} and d.plan_state = 'ready' order by d.position, c.position`)).rows as Row[];
  expect(ready.length).toBeGreaterThanOrEqual(40);
  return { sub, me, ready };
}
const until = async (done: () => Promise<boolean> | boolean) => {
  for (const end = Date.now() + 30_000; Date.now() < end && !(await done()); ) await new Promise((r) => setTimeout(r, 50));
  await wordPictures.idle!();
};
const bare = (id: string) => db.execute(sql`update cards set picture_id = null where id = ${id}`);
const pictureOf = async (id: string) => (await db.execute(sql`select picture_id from cards where id = ${id}`)).rows[0]!.picture_id as string | null;
// A deck the learner made with Kai: ready, not a deck of the plan.
async function ownDeck(sub: string, picturesStatus = 'ready', status = 'ready') {
  const id = crypto.randomUUID();
  await db.execute(sql`insert into decks (id, user_id, topic, title, reason, cefr, status, kind, pictures_status, pictures_tries) values (${id}, ${sub}, 'Persuasive Marketing Words', 'Persuasive Marketing Words', 'r', 'B2', ${status}, 'topic', ${picturesStatus}, 1)`);
  const [card] = (await db.execute(sql`insert into cards (deck_id, position, word, translation, example, example_translation) values (${id}, 0, 'take the guesswork out of', 'quitar las dudas', 'This tool takes the guesswork out of pricing.', 'et') returning id`)).rows as { id: string }[];
  return { deckId: id, cardId: card!.id };
}

test('a deck whose picture sheet failed in all its runs: its cards are healed one by one', async () => {
  const { sub, ready } = await learner();
  const deckId = ready[0]!.deck_id;
  const card = ready[0]!;
  await bare(card.id);
  const set = (status: string, tries: number, minutesAgo: number) => db.execute(sql`update decks set pictures_status = ${status}, pictures_tries = ${tries}, pictures_tried_at = now() - make_interval(mins => ${minutesAgo}) where id = ${deckId}`);

  // Runs are left: the deck's own retry draws the sheet (as before).
  await set('failed', PICTURE_TRIES - 1, 120);
  expect(await plan.wordsWithoutPicture(sub)).toEqual([]);
  expect(await plan.failedPictures(sub)).toEqual([deckId]);
  // No run is left: nothing else would ever draw this card.
  await set('failed', PICTURE_TRIES, 120);
  expect(await plan.failedPictures(sub)).toEqual([]);
  expect(await plan.wordsWithoutPicture(sub)).toEqual([{ deckId, cardId: card.id }]);
  // The last run died ("making" for too long): the same. A run that is still drawing is left alone.
  await set('making', PICTURE_TRIES, 120);
  expect(await plan.wordsWithoutPicture(sub)).toEqual([{ deckId, cardId: card.id }]);
  await set('making', PICTURE_TRIES, 1);
  expect(await plan.wordsWithoutPicture(sub)).toEqual([]);
});

test('a look at the plan draws the pictures of a deck that gave up', async () => {
  const { sub, me, ready } = await learner();
  const deckId = ready[0]!.deck_id;
  const mine = ready.filter((c) => c.deck_id === deckId).slice(0, 3);
  for (const c of mine) await bare(c.id);
  await db.execute(sql`update decks set pictures_status = 'failed', pictures_tries = ${PICTURE_TRIES}, pictures_tried_at = now() - interval '2 hours' where id = ${deckId}`);
  expect((await me('/v1/plan')).status).toBe(200);
  await until(async () => (await Promise.all(mine.map((c) => pictureOf(c.id)))).every((p) => p !== null));
  for (const c of mine) expect(await pictureOf(c.id)).toMatch(/^[0-9a-f-]{36}$/);
  expect(await plan.wordsWithoutPicture(sub)).toEqual([]);
});

test('a deck made with Kai (not a deck of the plan) is healed too; a deck idea and a deck still being made are not', async () => {
  const { sub, me } = await learner();
  const own = await ownDeck(sub);
  await ownDeck(sub, 'ready', 'proposed'); // a deck idea Kai only showed
  await ownDeck(sub, 'ready', 'generating');
  await ownDeck(sub, 'failed'); // its own sheet is tried again by the deck's retry
  await ownDeck(sub, 'none'); // made by a server with no pictures
  expect(await plan.wordsWithoutPicture(sub)).toEqual([own]);
  expect((await me('/v1/plan')).status).toBe(200);
  await until(async () => (await pictureOf(own.cardId)) !== null);
  expect(await pictureOf(own.cardId)).toMatch(/^[0-9a-f-]{36}$/); // a phrase of several words gets its picture like any word
});
