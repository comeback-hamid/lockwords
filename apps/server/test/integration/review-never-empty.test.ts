import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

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
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Hamid, TestFlight build 16 (2026-12-09): "Let's practice your first deck" opened an empty screen. The learner had
// finished today's own round before, so `GET /v1/review` answered with no items, and the full-screen first round
// (which only asks for today's round) drew nothing. The round is never empty while there is more to do: it hands out
// the next round, the same one `POST /v1/review/next` gives.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-never-empty-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));
const plan = createLearnerPlanStore(db);
const deps: PlanDeps = { plan, pictures: createPicturesStore(db), sheetMaker: fixtureSheetMaker(), templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;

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

type Item = { kind: string; card: { id: string }; check?: { id: string } };
type Round = { items: Item[]; canContinue: boolean };
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
const ids = (r: Round) => r.items.map((i) => `${i.kind}:${i.check?.id ?? i.card.id}`);

test("today's own round is done and there is more to do: the round is the next round, never empty", async () => {
  const me = await signIn(crypto.randomUUID());
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const first = (await (await me('/v1/review')).json()) as Round;
  expect(first.items.length).toBeGreaterThan(0);
  for (const i of first.items) {
    if (i.kind === 'card') expect((await me(`/v1/cards/${i.card.id}/swipe`, 'POST', { direction: 'got_it' })).status).toBe(200);
    else expect((await me(`/v1/checks/${i.check!.id}/answer`, 'POST', { choice: 0 })).status).toBe(200);
  }

  // The full-screen first round of a learner who comes through onboarding again asks only this.
  const again = (await (await me('/v1/review')).json()) as Round;
  expect(again.items.length).toBeGreaterThan(0);
  // It is the next round: "Continue" gives the same one, and asking again does not start another.
  const next = (await (await me('/v1/review/next', 'POST')).json()) as Round;
  expect(ids(next)).toEqual(ids(again));
  expect(ids((await (await me('/v1/review')).json()) as Round)).toEqual(ids(again));
}, 30_000);

test('one deck, or the word tapped on the widget: as before, only what is asked for', async () => {
  const me = await signIn(crypto.randomUUID());
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const first = (await (await me('/v1/review')).json()) as Round & { items: (Item & { card: { deckId: string } })[] };
  for (const i of first.items) {
    if (i.kind === 'card') await me(`/v1/cards/${i.card.id}/swipe`, 'POST', { direction: 'got_it' });
    else await me(`/v1/checks/${i.check!.id}/answer`, 'POST', { choice: 0 });
  }
  const word = first.items[0]!.card;
  const tapped = (await (await me(`/v1/review?first=${word.id}`)).json()) as { items: (Item & { card: { lookOnly?: boolean } })[] };
  expect(tapped.items.map((i) => [i.card.id, i.card.lookOnly])).toEqual([[word.id, true]]);
}, 30_000);
