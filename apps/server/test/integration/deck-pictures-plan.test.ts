import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { sql } from 'drizzle-orm';
import { PgBoss } from 'pg-boss';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createDecksStore } from '../../src/db/decks.js';
import { createPicturesStore } from '../../src/db/pictures.js';
import { createLearnerPlanStore } from '../../src/db/plan.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { loadEnv } from '../../src/env.js';
import { fixtureSheetMaker, type SheetMaker } from '../../src/llm/deck-pictures.js';
import { fixturePlanTexts } from '../../src/llm/plan-texts.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { createLibrary, GENERAL } from '../../src/plan/deck-picture.js';
import { createQueuedPlanJobs, inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { OWN_PICTURE_TRIES } from '../../src/plan/own-pictures.js';
import { readTemplates } from '../../src/plan/template.js';
import { createAccountStore } from '../../src/profile/account.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// A picture on every deck (docs/v2/round-2.md part 2), on the real database.
vi.setConfig({ testTimeout: 60_000 }); // a whole plan is made in most tests, on a Mac that other sessions use too
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-deck-pictures-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));

// The library of this test: a picture for each deck of the template, two topic pictures and two general ones.
const library = createLibrary(
  [
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ key: `deck-${n}`, title: `Deck ${n}`, tags: [] })),
    { key: 'cafes', title: 'Cafés and coffee', tags: ['latte', 'order', 'cup'] },
    { key: 'airport', title: 'At the airport', tags: ['flight', 'gate', 'passport'] },
    { key: `${GENERAL}01`, title: '', tags: [] },
    { key: `${GENERAL}02`, title: '', tags: [] },
  ],
  (key) => Buffer.from(`picture of ${key}`),
);

// The image model for the decks' own pictures: counted, and a test can make it fail or wait.
const good = fixtureSheetMaker();
let drawer: SheetMaker = good;
const sheets: number[] = []; // how many pictures each call was asked for
const deckSheetMaker: SheetMaker = { sheet: (items, grid) => (sheets.push(items.length), drawer.sheet(items, grid)) };
const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const deps: PlanDeps = {
  plan, pictures, sheetMaker: good, deckSheetMaker, deckPictures: library, templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker,
  tailor: fixturePlanTailor, contentMaker: fixtureContentMaker, texts: fixturePlanTexts,
};
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string, queued?: boolean) => Promise<Call>;
let app: ReturnType<typeof createApp>;
const boss = new PgBoss(env.DATABASE_URL);

beforeAll(async () => {
  const t = await makeTestKeys();
  await boss.start();
  const stores = { keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards: createCardsStore(db), pictures, learnerPlan: plan, deckPictures: library, account: createAccountStore(db) };
  app = createApp({ ...stores, planJobs: inlinePlanJobs(deps) });
  const queued = createApp({ ...stores, planJobs: await createQueuedPlanJobs(boss, deps) });
  signIn = async (sub, real = false) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json' };
    return async (path, method = 'GET', body) => (real ? queued : app).request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(async () => {
  await boss.stop();
  await pool.end();
});
beforeEach(() => {
  drawer = good;
  sheets.length = 0;
});

type PlanDeck = { id: string; title: string; kind: string; state: string; pictureUrl?: string };
type Plan = { decks: PlanDeck[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
async function learner(over: Record<string, unknown> = {}, firstWords: string | null = 'ordering coffee', queued = false) {
  const sub = crypto.randomUUID();
  const me = await signIn(sub, queued);
  expect((await me('/v1/profile', 'PUT', { ...profile, ...over })).status).toBe(200);
  if (firstWords) expect((await me('/v1/profile/chat', 'PUT', { name: 'Maya', firstWords })).status).toBe(200);
  return { sub, me };
}
const OWN = /^http:\/\/localhost\/pictures\/[0-9a-f-]{36}$/;
const fromLibrary = (key: string) => `http://localhost/pictures/deck/${key}.webp`;
const loads = async (url: string) => {
  const res = await app.request(new URL(url).pathname);
  return res.status === 200 && res.headers.get('content-type') === 'image/webp';
};
const addDeck = async (sub: string, title: string, over: { kind?: string; status?: string; planState?: string | null; position?: number | null; words?: string[] } = {}) => {
  const id = crypto.randomUUID();
  await db.execute(sql`insert into decks (id, user_id, topic, title, reason, cefr, status, kind, plan_state, position) values (${id}, ${sub}, ${title}, ${title}, 'r', 'A2', ${over.status ?? 'ready'}, ${over.kind ?? 'topic'}, ${over.planState ?? null}, ${over.position ?? null})`);
  for (const [at, word] of (over.words ?? ['w']).entries()) await db.execute(sql`insert into cards (deck_id, position, word, translation, example, example_translation) values (${id}, ${at}, ${word}, 't', 'e', 'et')`);
  return id;
};
// A look at the plan starts the background work and does not wait for it: wait here until it shows, or a short while for "nothing happens".
const until = async (done: () => Promise<boolean> | boolean) => {
  for (let i = 0; i < 100 && !(await done()); i++) await new Promise((r) => setTimeout(r, 50));
};
const quiet = () => new Promise((r) => setTimeout(r, 300));
const ago = (sub: string, minutes: number) => db.execute(sql`update decks set picture_tried_at = now() - make_interval(mins => ${minutes}) where user_id = ${sub} and picture_tried_at is not null`);

test('a plan from a template: every deck has a picture from the first read, skeleton decks too; the template decks show the template pictures', async () => {
  const { me } = await learner({}, null); // asked for nothing: the template as it is
  await me('/v1/plan', 'POST');
  const p = await json<Plan>(me('/v1/plan'));
  expect(p.decks.map((d) => d.state)).toEqual(['ready', 'ready', 'ready', 'skeleton', 'skeleton', 'skeleton']);
  expect(p.decks.map((d) => d.pictureUrl)).toEqual([1, 2, 3, 4, 5, 6].map((n) => fromLibrary(`deck-${n}`)));
  for (const d of p.decks) expect(await loads(d.pictureUrl!)).toBe(true);
  expect(sheets).toEqual([]); // nothing is drawn for a deck whose picture is in the library
});

test('the personal first deck is only this learner\'s: its own picture is drawn while the plan is made, the other decks keep the template pictures', async () => {
  const { sub, me } = await learner();
  await me('/v1/plan', 'POST');
  const p = await json<Plan>(me('/v1/plan'));
  expect(p.decks[0]!.title).toBe('For you: ordering coffee');
  expect(p.decks[0]!.pictureUrl).toMatch(OWN);
  expect(await loads(p.decks[0]!.pictureUrl!)).toBe(true);
  expect(p.decks.slice(1).map((d) => d.pictureUrl)).toEqual([1, 2, 3, 4, 5, 6].map((n) => fromLibrary(`deck-${n}`)));
  expect(sheets).toEqual([1]); // one small image for the one new topic
  // Reading again draws nothing more.
  await me('/v1/plan');
  await quiet();
  expect(sheets).toEqual([1]);
  expect((await db.execute(sql`select count(*)::int as n from decks where user_id = ${sub} and picture_id is not null`)).rows).toEqual([{ n: 1 }]);
});

test('the drawing fails: the deck shows the closest picture at once and keeps it; it is tried again later, and then no more', async () => {
  drawer = { sheet: () => Promise.reject(new Error('image model answered 429')) };
  const { sub, me } = await learner();
  await me('/v1/plan', 'POST');
  const first = async () => (await json<Plan>(me('/v1/plan'))).decks[0]!;
  expect((await first()).pictureUrl).toBe(fromLibrary('cafes')); // "ordering coffee": the closest by words
  expect(await loads(fromLibrary('cafes'))).toBe(true);
  const id = (await first()).id;
  const tries = async () => (await db.execute(sql`select picture_tries as n from decks where id = ${id}`)).rows[0]!.n;
  expect(await tries()).toBe(1);
  const calls = sheets.length;
  await me('/v1/plan'); // right away: the wait is not over
  await quiet();
  expect(sheets.length).toBe(calls);

  for (let n = 2; n <= OWN_PICTURE_TRIES; n++) {
    await ago(sub, 60);
    await me('/v1/plan');
    await until(async () => (await tries()) === n && sheets.length === n);
    expect(await tries()).toBe(n);
  }
  const end = sheets.length;
  expect(end).toBe(OWN_PICTURE_TRIES);
  await ago(sub, 600);
  await me('/v1/plan');
  await quiet();
  expect(sheets.length).toBe(end); // it stops for good: a picture the model refuses must not cost money for ever
  expect((await first()).pictureUrl).toBe(fromLibrary('cafes'));
});

test('the model works again before the tries are used up: the own picture takes the place of the closest one', async () => {
  drawer = { sheet: () => Promise.reject(new Error('image model answered 500')) };
  const { sub, me } = await learner();
  await me('/v1/plan', 'POST');
  expect((await json<Plan>(me('/v1/plan'))).decks[0]!.pictureUrl).toBe(fromLibrary('cafes'));
  drawer = good;
  await ago(sub, 60);
  await me('/v1/plan'); // the look that draws
  await until(async () => OWN.test((await json<Plan>(me('/v1/plan'))).decks[0]!.pictureUrl ?? ''));
  expect((await json<Plan>(me('/v1/plan'))).decks[0]!.pictureUrl).toMatch(OWN);
});

test('a plan made without a template (another learned language): every deck has a general picture at once, then its own, all drawn on one sheet', async () => {
  const { me } = await learner({ learningLanguage: 'es', nativeLanguage: 'en', level: 'brand_new', knownWords: null, cefr: null }, null, true);
  // The image model waits: the plan must be ready without it, and every deck must already have a picture.
  let release = () => {};
  drawer = { sheet: async (items, grid) => (await new Promise<void>((r) => (release = r)), good.sheet(items, grid)) };
  await me('/v1/plan', 'POST');
  let status = '';
  for (let i = 0; i < 200 && status !== 'ready'; i++) {
    await new Promise((r) => setTimeout(r, 50));
    status = (await json<{ state: string }>(me('/v1/plan/status'))).state;
  }
  expect(status).toBe('ready'); // "Making your plan" never waits for a deck's own picture
  await until(() => sheets.length > 0); // the drawing has started and waits
  const before = await json<Plan>(me('/v1/plan'));
  expect(before.decks.map((d) => d.title)).toEqual(['Mazo 1', 'Mazo 2', 'Mazo 3', 'Mazo 4']);
  for (const d of before.decks) {
    expect(d.pictureUrl).toMatch(/\/pictures\/deck\/general-0[12]\.webp$/);
    expect(await loads(d.pictureUrl!)).toBe(true);
  }
  release();
  let after = before;
  for (let i = 0; i < 200 && !after.decks.every((d) => OWN.test(d.pictureUrl ?? '')); i++) {
    await new Promise((r) => setTimeout(r, 50));
    after = await json<Plan>(me('/v1/plan'));
  }
  expect(after.decks.map((d) => OWN.test(d.pictureUrl ?? ''))).toEqual([true, true, true, true]);
  expect(new Set(after.decks.map((d) => d.pictureUrl)).size).toBe(4);
  expect(sheets).toEqual([4]); // one image call for the whole plan
}, 30_000);

test('an own deck, a deck from a Kai plan change and a single-word deck get a picture at once; a learner who had a plan before gets them on the next read', async () => {
  const { sub, me } = await learner({}, null);
  await me('/v1/plan', 'POST');
  // Rows as they are on the live server today: made before this rule, no picture of their own.
  const own = await addDeck(sub, 'Coffee with my team', { words: ['latte', 'cup'] });
  const changed = await addDeck(sub, 'My flight to Lisbon', { status: 'proposed', planState: 'skeleton', position: 9, words: ['gate', 'delay'] });
  const single = await addDeck(sub, 'Random Words 1', { kind: 'random', words: ['passport'] });
  drawer = { sheet: () => Promise.reject(new Error('down')) };
  const at = async () => new Map((await json<Plan>(me('/v1/plan'))).decks.map((d) => [d.id, d]));
  const first = await at();
  expect(first.get(own)).toMatchObject({ kind: 'own', pictureUrl: fromLibrary('cafes') });
  expect(first.get(changed)).toMatchObject({ kind: 'plan', state: 'skeleton', pictureUrl: fromLibrary('airport') });
  expect(first.get(single)).toMatchObject({ kind: 'random', pictureUrl: fromLibrary('airport') }); // by its words
  // The first read started its drawing in the background. Swap the drawer only after that drawing has asked the failing
  // one: else it may ask the good one, and its sheet would be counted below (CI saw [2, 2] on 2026-12-08).
  await until(() => sheets.length > 0);

  // Then their own pictures: one sheet for the two decks. A single-word deck shows its first word's picture, as before.
  drawer = good;
  sheets.length = 0;
  await ago(sub, 60);
  await me('/v1/plan');
  await until(async () => OWN.test((await at()).get(changed)!.pictureUrl ?? ''));
  const pictureId = crypto.randomUUID();
  await db.execute(sql`insert into card_pictures (id, data) values (${pictureId}, ${Buffer.from('word')})`);
  await db.execute(sql`update cards set picture_id = ${pictureId} where deck_id = ${single}`);
  const second = await at();
  expect(second.get(own)!.pictureUrl).toMatch(OWN);
  expect(second.get(changed)!.pictureUrl).toMatch(OWN);
  expect(second.get(own)!.pictureUrl).not.toBe(second.get(changed)!.pictureUrl);
  expect(second.get(single)!.pictureUrl).toBe(`http://localhost/pictures/${pictureId}`);
  expect(sheets).toEqual([2]);
  expect([...second.values()].every((d) => d.pictureUrl)).toBe(true);
});

test('a deck idea Kai only showed and a removed deck are never drawn', async () => {
  const { sub, me } = await learner({}, null);
  await me('/v1/plan', 'POST');
  await addDeck(sub, 'An idea about trains', { status: 'proposed' });
  const gone = await addDeck(sub, 'A deck I removed');
  await db.execute(sql`update decks set removed_at = now() where id = ${gone}`);
  await me('/v1/plan');
  await quiet();
  expect(sheets).toEqual([]);
});

test('no picture library and no image model (a server set up without them): the plan works as before', async () => {
  const t = await makeTestKeys();
  const bare = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards: createCardsStore(db), pictures, learnerPlan: plan, planJobs: inlinePlanJobs({ ...deps, deckPictures: undefined, deckSheetMaker: undefined }) });
  const headers = { Authorization: `Bearer ${await t.token({ sub: crypto.randomUUID() })}`, 'Content-Type': 'application/json' };
  await bare.request('/v1/profile', { method: 'PUT', headers, body: JSON.stringify(profile) });
  await bare.request('/v1/plan', { method: 'POST', headers });
  const p = await json<Plan>(bare.request('/v1/plan', { headers }));
  expect(p.decks[0]!.pictureUrl).toMatch(OWN); // the first word's picture, as before
  expect(p.decks[5]).not.toHaveProperty('pictureUrl');
});

test('delete account: the deck pictures drawn for this learner go too', async () => {
  const { sub, me } = await learner();
  await me('/v1/plan', 'POST');
  const url = (await json<Plan>(me('/v1/plan'))).decks[0]!.pictureUrl!;
  expect(await loads(url)).toBe(true);
  expect((await me('/v1/me', 'DELETE')).status).toBe(204);
  expect(await loads(url)).toBe(false);
  expect((await db.execute(sql`select count(*)::int as n from decks where user_id = ${sub}`)).rows).toEqual([{ n: 0 }]);
});
