import { sql } from 'drizzle-orm';
import { PgBoss } from 'pg-boss';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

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
import { fixturePlanTexts } from '../../src/llm/plan-texts.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor, type PlanTailor, type SkeletonInput, type TailorInput } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { createQueuedPlanJobs, inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// faster-plan part 2 (Hamid, 2026-12-12): the plan's skeleton is made early, from the saved profile alone, while the
// learner still answers Kai (POST /v1/plan/draft). makePlan then only tailors it: Kai's answers shape deck 1 and the order.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);

let tailor: PlanTailor = fixturePlanTailor;
const skeletons: SkeletonInput[] = [];
const tailored: TailorInput[] = [];
const judged: string[] = [];
const plan = createLearnerPlanStore(db);
// The server as it runs since 2026-12-08: no template reader, so every plan is made live.
const deps: PlanDeps = {
  plan, pictures: createPicturesStore(db), sheetMaker: fixtureSheetMaker(), checkMaker: fixtureQuickCheckMaker, contentMaker: fixtureContentMaker, texts: fixturePlanTexts,
  tailor: { tailor: (i) => (tailored.push(i), tailor.tailor(i)), skeleton: (i) => (skeletons.push(i), tailor.skeleton(i)) },
  level: { judge: async ({ deck }) => (judged.push(deck.title), []) },
  draftWait: { everyMs: 20, maxMs: 3000 },
};
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string, queued?: boolean) => Promise<Call>;
const boss = new PgBoss(env.DATABASE_URL);

beforeAll(async () => {
  const t = await makeTestKeys();
  await boss.start();
  const stores = { keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards: createCardsStore(db), pictures: deps.pictures, learnerPlan: plan };
  const inline = createApp({ ...stores, planJobs: inlinePlanJobs(deps) });
  const queued = createApp({ ...stores, planJobs: await createQueuedPlanJobs(boss, deps) });
  signIn = async (sub, real = false) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json' };
    return async (path, method = 'GET', body) => (real ? queued : inline).request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(async () => {
  await boss.stop();
  await pool.end();
});

type Status = { state: string; steps: { key: string; done: boolean }[] };
type Plan = { decks: { title: string; state: string }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
const ALL_DONE = ['pick', 'tailor', 'check', 'first_deck', 'pictures'].map((key) => ({ key, done: true }));
const titles = async (me: Call) => (await json<Plan>(me('/v1/plan'))).decks.map((d) => d.title);
const row = async (sub: string) => (await db.execute(sql`select state, draft_state, draft is not null as has_draft, template_id from plans where user_id = ${sub}`)).rows[0];
const reset = () => void ((tailor = fixturePlanTailor), (skeletons.length = 0), (tailored.length = 0), (judged.length = 0));

async function learner(queued = false) {
  const sub = crypto.randomUUID();
  const me = await signIn(sub, queued);
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  return { sub, me };
}
const chat = (me: Call) => me('/v1/profile/chat', 'PUT', { name: 'Maya', firstWords: 'ordering coffee' });

test('no profile: no draft', async () => {
  const me = await signIn(crypto.randomUUID());
  expect((await me('/v1/plan/draft', 'POST')).status).toBe(409);
});

test('the draft is made from the profile alone; it is not a plan; the plan then only tailors it', async () => {
  reset();
  const { sub, me } = await learner();
  const made = await me('/v1/plan/draft', 'POST');
  expect(made.status).toBe(202);
  expect(await made.json()).toEqual({ state: 'ready' });
  expect(skeletons).toHaveLength(1);
  expect(skeletons[0]!.learner).toMatchObject({ firstWords: null, name: null });
  expect(await row(sub)).toEqual({ state: 'draft', draft_state: 'ready', has_draft: true, template_id: null });
  // A draft is not a plan: no status, no plan, no decks.
  expect((await me('/v1/plan/status')).status).toBe(404);
  expect((await me('/v1/plan')).status).toBe(404);
  expect(Number((await db.execute(sql`select count(*) as n from decks where user_id = ${sub}`)).rows[0]!.n)).toBe(0);
  // Asking again while a fresh one exists does nothing new.
  expect(await json(me('/v1/plan/draft', 'POST'))).toEqual({ state: 'ready' });
  expect(skeletons).toHaveLength(1);

  // Kai's answers come, then the plan: no second skeleton call, one tailoring call with the chat answers.
  await chat(me);
  expect(await json<Status>(me('/v1/plan', 'POST'))).toEqual({ state: 'ready', steps: ALL_DONE });
  expect(skeletons).toHaveLength(1);
  expect(tailored).toHaveLength(1);
  expect(tailored[0]!.learner).toMatchObject({ firstWords: 'ordering coffee', name: 'Maya' });
  expect(tailored[0]!.template.decks.map((d) => d.title)).toEqual(['Mazo 1', 'Mazo 2', 'Mazo 3', 'Mazo 4']);
  expect(await titles(me)).toEqual(['For you: ordering coffee', 'Mazo 1', 'Mazo 2', 'Mazo 3', 'Mazo 4']);
  // Draft decks were never judged like template files: the level check judges what is shown first. (Decks 2 and 3
  // are judged again when they are prepared, as in every plan with no template: src/plan/prepare.ts.)
  expect(judged.slice(0, 3)).toEqual(['For you: ordering coffee', 'Mazo 1', 'Mazo 2']);
  expect(judged).not.toContain('Mazo 3');
  expect(await row(sub)).toMatchObject({ state: 'ready', template_id: null });
  // A plan is there: a draft call now makes nothing.
  expect(await json(me('/v1/plan/draft', 'POST'))).toEqual({ state: 'ready' });
  expect(skeletons).toHaveLength(1);
});

test('a draft still being made is waited for, then used', async () => {
  reset();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  tailor = { ...fixturePlanTailor, skeleton: async (i) => (await gate, fixturePlanTailor.skeleton(i)) };
  const { me } = await learner();
  const drafting = me('/v1/plan/draft', 'POST'); // the app never waits for it
  await vi.waitFor(() => expect(skeletons).toHaveLength(1));
  await chat(me);
  const making = me('/v1/plan', 'POST');
  setTimeout(release, 150);
  expect(await json<Status>(making)).toEqual({ state: 'ready', steps: ALL_DONE });
  expect((await drafting).status).toBe(202);
  expect(skeletons).toHaveLength(1); // the plan waited for the draft and made no skeleton of its own
  expect(await titles(me)).toEqual(['For you: ordering coffee', 'Mazo 1', 'Mazo 2', 'Mazo 3', 'Mazo 4']);
});

test('a draft that failed, or was made from another profile, is not used: the plan makes its skeleton as before', async () => {
  reset();
  tailor = { ...fixturePlanTailor, skeleton: async () => Promise.reject(new Error('model down')) };
  const failed = await learner();
  expect(await json(failed.me('/v1/plan/draft', 'POST'))).toEqual({ state: 'failed' });
  expect(await row(failed.sub)).toMatchObject({ state: 'draft', draft_state: 'failed', has_draft: false });
  tailor = fixturePlanTailor;
  skeletons.length = 0;
  await chat(failed.me);
  expect(await json<Status>(failed.me('/v1/plan', 'POST'))).toEqual({ state: 'ready', steps: ALL_DONE });
  expect(skeletons).toHaveLength(1);
  expect(tailored).toHaveLength(0);
  expect(await titles(failed.me)).toEqual(['Mazo 1', 'Mazo 2', 'Mazo 3', 'Mazo 4']);

  reset();
  const stale = await learner();
  await stale.me('/v1/plan/draft', 'POST');
  expect((await stale.me('/v1/profile', 'PUT', { ...profile, goal: 'work' })).status).toBe(200); // the learner went back and changed the goal
  await chat(stale.me);
  expect(await json<Status>(stale.me('/v1/plan', 'POST'))).toEqual({ state: 'ready', steps: ALL_DONE });
  expect(skeletons).toHaveLength(2); // the draft, then the plan's own skeleton
  expect(tailored).toHaveLength(0);
  expect(skeletons[1]!.learner).toMatchObject({ goal: 'work', firstWords: 'ordering coffee' });
});

test('a changed profile makes a new draft; the same profile does not', async () => {
  reset();
  const { me } = await learner();
  await me('/v1/plan/draft', 'POST');
  await me('/v1/plan/draft', 'POST');
  expect(skeletons).toHaveLength(1);
  await me('/v1/profile', 'PUT', { ...profile, level: 'intermediate', cefr: 'B1', knownWords: 2600 });
  expect(await json(me('/v1/plan/draft', 'POST'))).toEqual({ state: 'ready' });
  expect(skeletons).toHaveLength(2);
});

test('the real queue: the answer comes at once and the draft is made in the background', async () => {
  reset();
  const { sub, me } = await learner(true);
  const made = await me('/v1/plan/draft', 'POST');
  expect(made.status).toBe(202);
  expect(await made.json()).toEqual({ state: 'making' });
  await vi.waitFor(async () => expect(await row(sub)).toMatchObject({ state: 'draft', draft_state: 'ready', has_draft: true }), { timeout: 10_000, interval: 100 });
  expect(skeletons).toHaveLength(1);
});
