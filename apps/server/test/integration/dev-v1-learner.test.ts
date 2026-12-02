import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createDecksStore } from '../../src/db/decks.js';
import { createPicturesStore } from '../../src/db/pictures.js';
import { createLearnerPlanStore } from '../../src/db/plan.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { loadEnv } from '../../src/env.js';
import { fixtureSheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { devV1LearnerRoutes } from '../../src/routes/dev-v1-learner.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// The local-only route behind the Maestro flow "an old V1 learner opens V2": the plan goes, a started deck stays as a
// V1 deck, and "Make my plan" (POST /v1/plan) then keeps that deck as an own deck right after the deck in use.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-v1-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));
const plan = createLearnerPlanStore(db);
const deps: PlanDeps = { plan, pictures: createPicturesStore(db), sheetMaker: fixtureSheetMaker(), templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;
const dev = devV1LearnerRoutes(db);
const post = (body: unknown) => dev.request('/dev/v1-learner', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards: createCardsStore(db), pictures: deps.pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps) });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(async () => {
  await pool.end();
});

type PlanDeck = { id: string; title: string; kind: string; started: boolean };
type Plan = { decks: PlanDeck[] };
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };

test('a V2 learner with one started deck becomes a V1 learner; Make my plan keeps that deck as an own deck', async () => {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const before = (await (await me('/v1/plan')).json()) as Plan;
  const first = before.decks[0]!;
  const round = (await (await me('/v1/review')).json()) as { items: { kind: string; card: { id: string } }[] };
  expect((await me(`/v1/cards/${round.items[0]!.card.id}/swipe`, 'POST', { direction: 'got_it' })).status).toBe(200);

  const res = await post({ userId: sub });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ keptDecks: 1 });
  expect((await me('/v1/plan')).status).toBe(404);
  const left = await db.execute(sql`select id, plan_state from decks where user_id = ${sub} and removed_at is null`);
  expect(left.rows).toEqual([{ id: first.id, plan_state: null }]);

  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const after = (await (await me('/v1/plan')).json()) as Plan;
  const old = after.decks.find((d) => d.id === first.id)!;
  expect(old.kind).toBe('own');
  expect(old.started).toBe(true);
  expect(after.decks.findIndex((d) => d.id === first.id)).toBe(1); // right after the deck in use
});

test('a wrong user id is refused', async () => {
  for (const body of [{ userId: 'me' }, {}, null]) expect((await post(body)).status).toBe(400);
});
