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
import { devPracticeReadyRoutes } from '../../src/routes/dev-practice-ready.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// The local-only route behind the Maestro flow "practice-sentence" (V3 batch 3): the learner becomes B1, the words they
// have seen go to stage 4, and the next round has Make a sentence checks for them.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-ready-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));
const plan = createLearnerPlanStore(db);
const deps: PlanDeps = { plan, pictures: createPicturesStore(db), sheetMaker: fixtureSheetMaker(), templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;
const dev = devPracticeReadyRoutes(db);
const post = (body: unknown) => dev.request('/dev/practice-ready', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards: createCardsStore(db), pictures: deps.pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps) });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC', 'X-Practice': '3' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(async () => {
  await pool.end();
});

type Item = { kind: string; card: { id: string }; check?: { type: string } };
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };

test('a seen word gets Make a sentence in the next round', async () => {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const round = (await (await me('/v1/review')).json()) as { items: Item[] };
  const cards = round.items.filter((i) => i.kind === 'card');
  for (const i of cards) expect((await me(`/v1/cards/${i.card.id}/swipe`, 'POST', { direction: 'got_it' })).status).toBe(200);

  const res = await post({ userId: sub });
  expect(res.status).toBe(200);
  expect(((await res.json()) as { words: number }).words).toBe(cards.length);
  const stages = await db.execute(sql`select distinct c.stage from cards c join decks d on d.id = c.deck_id where d.user_id = ${sub} and c.stage > 0`);
  expect(stages.rows).toEqual([{ stage: 4 }]);

  const next = (await (await me('/v1/review/next', 'POST')).json()) as { items: Item[] };
  const types = next.items.flatMap((i) => (i.check ? [i.check.type] : []));
  expect(types.length).toBeGreaterThan(0);
  // Build 12 (102): Make a sentence first, and never the same type twice in a row (the types take turns).
  expect(types[0]).toBe('sentence');
  expect(types.every((t, i) => i === 0 || t !== types[i - 1])).toBe(true);
});

test('a wrong user id is refused', async () => {
  for (const body of [{ userId: 'me' }, {}, null]) expect((await post(body)).status).toBe(400);
});
