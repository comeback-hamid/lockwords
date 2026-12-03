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
import { createPlanChangeStore } from '../../src/db/plan-changes.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { inlineWordPictureJobs } from '../../src/decks/word-pictures.js';
import { loadEnv } from '../../src/env.js';
import { createKaiNotices } from '../../src/kai/notice.js';
import { createNoticeStore } from '../../src/kai/notice-store.js';
import { createPlanChanges, inlinePlanChangeJobs, type PlanChangeDeps } from '../../src/kai/plan-change.js';
import { scriptReader } from '../../src/kai/script.js';
import { fixturePlanChanger } from '../../src/llm/change-plan.js';
import { fixtureSheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { inlineSpareJobs } from '../../src/review/spare.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Kai notices that the new words are too easy or too hard, on the real database (docs/v2/round-2.md 7).
// The clock is set by the test. The plan change runs with the stand-in changer, in the call that starts it.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-notice-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 8, 20)));

const DAY = 86_400_000;
const START = new Date('2026-12-03T10:00:00Z');
let now = START;
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const plan = createLearnerPlanStore(db);
  const pictures = createPicturesStore(db);
  const cards = createCardsStore(db);
  const sheetMaker = fixtureSheetMaker();
  const deps: PlanDeps = { plan, pictures, sheetMaker, templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };
  const planJobs = inlinePlanJobs(deps);
  const changeDeps: PlanChangeDeps = { changes: createPlanChangeStore(db, () => now), plan, changer: fixturePlanChanger, planJobs };
  const planChanges = createPlanChanges(changeDeps, inlinePlanChangeJobs(changeDeps));
  // The learner's own language is "translated" by a stand-in, and kept nowhere.
  const script = scriptReader({ kaiScripts: { get: async () => null, save: async () => {} }, scriptTranslator: { translate: async (_language, english) => Object.fromEntries(Object.entries(english).map(([k, v]) => [k, `ES ${v}`])) } });
  const kaiNotices = createKaiNotices({ store: createNoticeStore(db), planChanges, script, languages: (userId) => cards.languages(userId), now: () => now });
  const spareJobs = inlineSpareJobs({ plan, cards, contentMaker: fixtureContentMaker, checkMaker: fixtureQuickCheckMaker, wordPictures: inlineWordPictureJobs({ pictures, sheetMaker }) });
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs, spareJobs, planChanges, kaiNotices, reviewNow: () => now });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
beforeEach(() => {
  now = START;
});
afterAll(() => pool.end());

type Line = { text: string; translation?: string };
type Notice = { id: string; kind: string; step: number; lines: Line[]; options?: { key: string; text: string; translation?: string }[]; changed?: string[]; changedTranslations?: string[]; planChanged?: { state: string; added: string[]; harder: number; changed: number; removed: string[] } };
type Round = { items: { kind: string; card: { id: string; stage: number } }[] };
type Plan = { decks: { id: string; title: string; started: boolean; kind: string }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [], wordsPerDay: 15 };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function learner() {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const notice = async () => (await json<{ notice: Notice | null }>(me('/v1/kai/notice'))).notice;
  // Swipes on new words, one after the other: `plan` says how many of each direction. 5 more new words when today's are used up.
  const swipeNew = async (plan: [string, number][]) => {
    for (const [direction, count] of plan) {
      for (let done = 0, tries = 0; done < count; ) {
        const fresh = (await json<Round>(me('/v1/review'))).items.filter((i) => i.kind === 'card' && i.card.stage === 0);
        if (fresh.length === 0) {
          expect(++tries).toBeLessThan(40); // a deck may still be on its way (the stand-in jobs run in the background)
          await me('/v1/review/more', 'POST', { count: 5 });
          await wait(100);
          continue;
        }
        now = new Date(now.getTime() + 1000);
        expect((await me(`/v1/cards/${fresh[0]!.card.id}/swipe`, 'POST', { direction })).status).toBe(200);
        done++;
      }
    }
  };
  // Kai's check after a swipe runs in the background: wait until the notice is there.
  const noticeSoon = async () => {
    for (let i = 0; i < 100; i++) {
      const n = await notice();
      if (n) return n;
      await wait(100);
    }
    return null;
  };
  const rows = async () => (await db.execute(sql`select kind, step, state from kai_notices where user_id = ${sub} order by created_at, step`)).rows;
  return { sub, me, notice, noticeSoon, swipeNew, rows };
}

test('too easy, two steps: after 20 new words Kai asks and changes nothing; a yes, and after the next 20 the plan is harder and Kai tells what changed', async () => {
  const l = await learner();
  expect(await l.notice()).toBe(null);
  await l.swipeNew([['too_easy', 8], ['got_it', 11]]);
  expect(await l.notice()).toBe(null); // 19 words: not yet
  await l.swipeNew([['got_it', 1]]);

  // Step 1: Kai asks. Lines in the learned language, the learner's own language under them.
  const asked = (await l.noticeSoon())!;
  expect(asked).toEqual({
    id: expect.any(String),
    kind: 'easy',
    step: 1,
    lines: [{ text: 'I feel these words are **easy** for you. Is that right?', translation: 'ES I feel these words are **easy** for you. Is that right?' }],
    options: [
      { key: 'yes', text: 'Yes, too easy', translation: 'ES Yes, too easy' },
      { key: 'no', text: 'No, they’re fine', translation: 'ES No, they’re fine' },
    ],
  });
  expect((await l.notice())!.id).toBe(asked.id); // it stays until it is answered
  const before = (await json<Plan>(l.me('/v1/plan'))).decks;
  expect(await db.execute(sql`select 1 from plan_changes where user_id = ${l.sub}`)).toMatchObject({ rowCount: 0 }); // nothing changed

  expect((await l.me(`/v1/kai/notice/${asked.id}/answer`, 'POST', { key: 'maybe' })).status).toBe(400);
  expect((await l.me(`/v1/kai/notice/${crypto.randomUUID()}/answer`, 'POST', { key: 'yes' })).status).toBe(404);
  const stranger = await signIn(crypto.randomUUID());
  expect((await stranger(`/v1/kai/notice/${asked.id}/answer`, 'POST', { key: 'yes' })).status).toBe(404);
  now = new Date(now.getTime() + 1000);
  const yes = await l.me(`/v1/kai/notice/${asked.id}/answer`, 'POST', { key: 'yes' });
  expect(yes.status).toBe(200);
  expect(await yes.json()).toEqual({ lines: [{ text: 'OK. I’ll watch your next **20** words. If they are still easy, I’ll change your decks to match your level.', translation: expect.stringMatching(/^ES OK\. /) }] });
  expect(await l.notice()).toBe(null);
  expect((await l.me(`/v1/kai/notice/${asked.id}/answer`, 'POST', { key: 'no' })).status).toBe(409); // answered before
  expect(await l.rows()).toEqual([{ kind: 'easy', step: 1, state: 'watching' }]);

  // Step 2: the next 20 words are still easy. The plan changes by itself and Kai tells.
  now = new Date(now.getTime() + DAY);
  await l.swipeNew([['got_it', 11], ['too_easy', 8]]);
  expect(await l.notice()).toBe(null);
  await l.swipeNew([['too_easy', 1]]);
  const told = (await l.noticeSoon())!;
  expect(told).toMatchObject({ kind: 'easy', step: 2, lines: [{ text: 'Your new words were still **easy**, so I changed your decks to match your level ✅', translation: expect.stringMatching(/^ES /) }], planChanged: { state: 'done', added: [], changed: 0, removed: [] } });
  expect(told.id).not.toBe(asked.id);
  expect(told).not.toHaveProperty('options');
  const harder = told.planChanged!.harder;
  expect(harder).toBeGreaterThan(0);
  expect(told.changed).toEqual([`Decks one step harder: **${harder}**`]);
  expect(told.changedTranslations).toEqual([`ES Decks one step harder: **${harder}**`]);
  // Only decks that were not started changed: they are new decks in the old places.
  const after = (await json<Plan>(l.me('/v1/plan'))).decks;
  expect(after.map((d) => d.title)).toEqual(before.map((d) => d.title));
  const startedIds = after.filter((d) => d.started).map((d) => d.id);
  expect(startedIds.length).toBeGreaterThan(0);
  for (const id of startedIds) expect(before.map((d) => d.id)).toContain(id);
  expect(after.filter((d) => !before.some((b) => b.id === d.id))).toHaveLength(harder);

  // Seen: the notice is closed, and Kai is quiet for 7 days.
  expect((await l.me(`/v1/kai/notice/${crypto.randomUUID()}/seen`, 'POST')).status).toBe(404);
  expect((await l.me(`/v1/kai/notice/${told.id}/seen`, 'POST')).status).toBe(204);
  expect((await l.me(`/v1/kai/notice/${told.id}/seen`, 'POST')).status).toBe(204);
  expect(await l.notice()).toBe(null);
  expect(await l.rows()).toEqual([{ kind: 'easy', step: 1, state: 'closed' }, { kind: 'easy', step: 2, state: 'closed' }]);
  const [quiet] = (await db.execute(sql`select quiet_until from kai_notices where id = ${told.id}`)).rows;
  expect(new Date(String(quiet!.quiet_until)).getTime()).toBe(now.getTime() + 7 * DAY);
}, 120_000);

test('too hard: a no keeps the plan, the count starts again and Kai does not ask for 7 days; after a yes with the sign gone Kai says nothing', async () => {
  const l = await learner();
  await l.swipeNew([['hard', 10], ['got_it', 10]]);
  const asked = (await l.noticeSoon())!;
  expect(asked).toMatchObject({ kind: 'hard', step: 1, lines: [{ text: 'I feel these words are **hard** for you. Is that right?' }] });
  expect(asked.options!.map((o) => o.text)).toEqual(['Yes, too hard', 'No, they’re fine']);
  now = new Date(now.getTime() + 1000);
  expect(await json(l.me(`/v1/kai/notice/${asked.id}/answer`, 'POST', { key: 'no' }))).toEqual({ lines: [{ text: 'OK, we keep going.', translation: 'ES OK, we keep going.' }] });
  expect(await l.rows()).toEqual([{ kind: 'hard', step: 1, state: 'closed' }]);

  // The next 20 words are hard again: Kai is quiet for 7 days, then asks again.
  now = new Date(now.getTime() + DAY);
  await l.swipeNew([['hard', 10], ['got_it', 10]]);
  await wait(300);
  expect(await l.notice()).toBe(null);
  now = new Date(now.getTime() + 7 * DAY);
  const again = (await l.noticeSoon())!;
  expect(again).toMatchObject({ kind: 'hard', step: 1 });
  expect(again.id).not.toBe(asked.id);

  // Yes, but the next 20 words are fine: Kai says nothing, nothing changes, the count starts again.
  now = new Date(now.getTime() + 1000);
  expect((await l.me(`/v1/kai/notice/${again.id}/answer`, 'POST', { key: 'yes' })).status).toBe(200);
  await l.swipeNew([['got_it', 20]]);
  await wait(300);
  expect(await l.notice()).toBe(null);
  expect((await l.rows()).map((r) => r.state)).toEqual(['closed', 'closed']);
  expect(await db.execute(sql`select 1 from plan_changes where user_id = ${l.sub}`)).toMatchObject({ rowCount: 0 });
}, 120_000);
