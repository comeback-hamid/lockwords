import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createDecksStore } from '../../src/db/decks.js';
import { createPicturesStore } from '../../src/db/pictures.js';
import { createKaiStore } from '../../src/db/kai.js';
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
import { fixtureDeckFit } from '../../src/llm/deck-fit.js';
import { fixtureSheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureKaiChat, type KaiContext } from '../../src/llm/kai-chat.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { inlineSpareJobs } from '../../src/review/spare.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// b20-level-fit on the real database (design.md D4 to D8): Kai's message after the first round, the deck-fit check it
// starts, and the migration's one-time row. The clock is set by the test. The check runs with the stand-in judge and
// writer (src/llm/deck-fit.ts: easy makes the first deck that can change harder, hard makes it easier), in the call that starts it.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-b20-fit-`);
const seenByKai: KaiContext[] = [];
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 8, 20)));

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
  const changeDeps: PlanChangeDeps = { changes: createPlanChangeStore(db, () => now), plan, changer: fixturePlanChanger, planJobs, fit: fixtureDeckFit };
  const planChanges = createPlanChanges(changeDeps, inlinePlanChangeJobs(changeDeps));
  // The learner's own language is "translated" by a stand-in, and kept nowhere.
  const script = scriptReader({ kaiScripts: { get: async () => null, save: async () => {} }, scriptTranslator: { translate: async (_language, english) => Object.fromEntries(Object.entries(english).map(([k, v]) => [k, `ES ${v}`])) } });
  const kaiNotices = createKaiNotices({ store: createNoticeStore(db), planChanges, script, languages: (userId) => cards.languages(userId), now: () => now });
  const spareJobs = inlineSpareJobs({ plan, cards, contentMaker: fixtureContentMaker, checkMaker: fixtureQuickCheckMaker, wordPictures: inlineWordPictureJobs({ pictures, sheetMaker }) });
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs, spareJobs, planChanges, kaiNotices, reviewNow: () => now, kai: createKaiStore(db, () => now), kaiNow: () => now, kaiChat: { answer: (c) => (seenByKai.push(c), fixtureKaiChat.answer(c)) } });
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
type Notice = { id: string; kind: string; step: number; part?: string; firstRound?: boolean; lines: Line[]; options?: { key: string; text: string; translation?: string }[]; changed?: string[]; changedTranslations?: string[]; planChanged?: { state: string; added: string[]; harder: number; changed: number; removed: string[] } };
type Round = { items: { kind: string; card: { id: string; stage: number; planted?: boolean } }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [], wordsPerDay: 15 };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
// The deck-fit check started by Kai's check after a swipe runs in the background: wait until it ended.
const settled = async (sub: string) => {
  for (let i = 0; i < 100 && (await db.execute(sql`select 1 from plan_changes where user_id = ${sub} and state = 'working'`)).rowCount; i++) await wait(100);
};

const reply = (l: { me: Call }, id: string, body: unknown) => l.me(`/v1/kai/notice/${id}/reply`, 'POST', body);

async function learner() {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const notice = async (flow = 3) => (await json<{ notice: Notice | null }>(me(`/v1/kai/notice${flow === 1 ? '' : `?flow=${flow}`}`))).notice;
  const swipeNew = async (plan: [string, number][]) => {
    for (const [direction, count] of plan) {
      for (let done = 0, tries = 0; done < count; ) {
        const fresh = (await json<Round>(me('/v1/review'))).items.filter((i) => i.kind === 'card' && i.card.planted === false);
        if (fresh.length === 0) {
          expect(++tries).toBeLessThan(40);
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
  const rows = async () => (await db.execute(sql`select kind, about, step, state, quiet_until from kai_notices where user_id = ${sub} order by created_at, step`)).rows;
  const changes = async () => (await settled(sub), await db.execute(sql`select source, state, summary from plan_changes where user_id = ${sub} order by created_at`)).rows as { source: string; state: string; summary: { harder: string[]; changed: string[]; easier: string[]; kept: number } | null }[];
  const titles = async () => (await json<{ decks: { title: string }[] }>(me('/v1/plan'))).decks.map((d) => d.title);
  return { sub, me, notice, swipeNew, rows, changes, titles };
}

test('first round easy: Kai tells after 10 swipes when the app asks; the check changes only the decks that do not fit; the card; no quiet time', async () => {
  const l = await learner();
  const before = await l.titles();
  await l.swipeNew([['too_easy', 5], ['got_it', 4]]);
  expect(await l.notice()).toBe(null); // 9 swipes: not yet
  await l.swipeNew([['got_it', 1]]);
  expect(await l.rows()).toEqual([]); // the round's checks are not answered: Kai waits for the app to ask
  const told = (await l.notice())!;
  expect(told).toEqual({
    id: expect.any(String),
    kind: 'easy',
    step: 1,
    part: 'tell',
    firstRound: true,
    lines: [{ text: 'These first words looked **easy** for you 😄 I’m checking your next decks. I’ll only change the ones that don’t fit.', translation: expect.stringMatching(/^ES These first/) }],
    options: [{ key: 'ok', text: 'Cool, I’ll keep swiping 👍', translation: 'ES Cool, I’ll keep swiping 👍' }],
  });
  // The check ran at once, on those 10 swipes.
  const [change] = await l.changes();
  expect(change).toMatchObject({ source: 'first_round', state: 'done', summary: { harder: [expect.any(String)], changed: [], easier: [], kept: 5 } });
  const after = await l.titles();
  expect(after[0]).toBe(before[0]); // the started deck never changes
  expect(after.length).toBe(before.length);
  expect(after.filter((t, i) => t !== before[i])).toHaveLength(0); // a changed deck keeps its title; its words changed
  // OK: back to swiping. The card comes on the next read.
  now = new Date(now.getTime() + 1000);
  expect(await json(reply(l, told.id, { key: 'ok' }))).toEqual({ lines: [] });
  const card = (await l.notice())!;
  expect(card).toMatchObject({ id: told.id, kind: 'easy', step: 2, part: 'changed', firstRound: true, lines: [{ text: 'I checked your next decks and changed only the ones that didn’t fit ✅' }], changed: ['Decks one step harder: **1**', 'Your other next decks already fit you.'], planChanged: { state: 'done', harder: 1, changed: 0, easier: 0, kept: 5 } });
  expect((await l.me(`/v1/kai/notice/${told.id}/seen`, 'POST')).status).toBe(204);
  expect(await l.notice()).toBe(null);
  expect(await l.rows()).toEqual([{ kind: 'easy', about: 'first_round', step: 2, state: 'closed', quiet_until: null }]); // no quiet time
  // Once: more swipes never read the first round again.
  await l.swipeNew([['too_easy', 5]]);
  expect(await l.notice()).toBe(null);
  expect(await l.changes()).toHaveLength(1);
}, 180_000);

test('first round hard: the decks that are too hard get easier; the two quick checks of the first round are enough to read it', async () => {
  const l = await learner();
  await l.swipeNew([['hard', 6], ['got_it', 4]]);
  const round = await json<{ items: { kind: string; check?: { id: string } }[] }>(l.me('/v1/review'));
  const two = round.items.filter((i) => i.kind === 'check').slice(0, 2);
  expect(two).toHaveLength(2); // the first round's 2 quick checks
  for (const c of two) expect((await l.me(`/v1/checks/${c.check!.id}/answer`, 'POST', { choice: 0 })).status).toBe(200);
  await l.swipeNew([['got_it', 1]]); // the check after a swipe reads it now, before the app asks
  for (let i = 0; i < 50 && (await l.rows()).length === 0; i++) await wait(100); // Kai's check after a swipe runs in the background
  expect((await l.rows()).map((r) => r.about)).toEqual(['first_round']);
  const told = (await l.notice())!;
  expect(told).toMatchObject({ kind: 'hard', step: 1, firstRound: true, lines: [{ text: expect.stringMatching(/^Some of these first words were \*\*hard\*\*/) }] });
  const [change] = await l.changes();
  expect(change).toMatchObject({ source: 'first_round', state: 'done', summary: { easier: [expect.any(String)], kept: 5 } });
  expect(change!.summary!.changed).toEqual(change!.summary!.easier); // older apps count them as "other words"
  await l.me(`/v1/kai/notice/${told.id}/seen`, 'POST');
  expect(await l.notice()).toMatchObject({ step: 2, changed: ['Decks that are easier now: **1**', 'Your other next decks already fit you.'], planChanged: { changed: 1, easier: 1 } });
}, 180_000);

test('first round about right: Kai congratulates and offers to change the plan; nothing is checked; the plan option goes to Kai’s chat', async () => {
  const l = await learner();
  await l.swipeNew([['got_it', 8], ['too_easy', 2]]);
  const fit = (await l.notice())!;
  expect(fit).toMatchObject({
    kind: 'fit',
    step: 1,
    part: 'tell',
    firstRound: true,
    lines: [{ text: 'Congrats on your first practice! 🎉 The level of your cards looks right. If you have a question or want to change anything, I can help you change your plan.' }],
    options: [{ key: 'ok' }, { key: 'plan', text: 'Change my plan', translation: 'ES Change my plan' }],
  });
  expect(await l.changes()).toEqual([]);
  // "Change my plan": the app sends the text to Kai's chat with the message's id. Kai's chat goes on; the message closes.
  const before = seenByKai.length;
  expect((await l.me('/v1/kai/chat/turns', 'POST', { text: 'Change my plan', noticeId: fit.id })).status).toBe(200);
  expect(seenByKai.slice(before).at(-1)!.history.at(-1)).toEqual({ from: 'kai', text: fit.lines[0]!.text });
  expect(await l.notice()).toBe(null);
  expect(await l.rows()).toEqual([{ kind: 'fit', about: 'first_round', step: 1, state: 'closed', quiet_until: null }]);
  // The 20-swipe notice counts only swipes after the first round.
  await l.swipeNew([['too_easy', 8], ['got_it', 11]]);
  expect(await l.notice()).toBe(null);
  await l.swipeNew([['got_it', 1]]);
  expect(await l.notice()).toMatchObject({ kind: 'easy', step: 1, lines: [{ text: expect.stringMatching(/^These words look \*\*easy\*\*/) }] });
  expect(fit.firstRound).toBe(true);
}, 180_000);

test('older apps: flow 2 never shows the fit message (it closes); flow 1 shows no first-round message, and the check still runs', async () => {
  const two = await learner();
  await two.swipeNew([['got_it', 10]]);
  expect(await two.notice(2)).toBe(null);
  expect(await two.rows()).toEqual([{ kind: 'fit', about: 'first_round', step: 1, state: 'closed', quiet_until: null }]);
  const easy = await learner();
  await easy.swipeNew([['too_easy', 5], ['got_it', 5]]);
  expect(await easy.notice(2)).toMatchObject({ kind: 'easy', firstRound: true, options: [{ key: 'ok' }] });
  const one = await learner();
  await one.swipeNew([['too_easy', 5], ['got_it', 5]]);
  expect(await one.notice(1)).toBe(null);
  expect(await one.changes()).toMatchObject([{ source: 'first_round', state: 'done' }]);
  expect(await one.notice(1)).toBe(null); // the card is not shown to it either
  expect((await one.rows()).map((r) => r.state)).toEqual(['closed']);
}, 180_000);

test('the migration: a learner with 10 or more swipes on new words before this server gets a closed first-round row, at their 10th swipe', async () => {
  const l = await learner();
  await l.swipeNew([['too_easy', 12]]);
  await db.execute(sql`delete from kai_notices where user_id = ${l.sub}`); // as if they swiped with an older server
  await db.execute(sql`delete from plan_changes where user_id = ${l.sub}`);
  const file = readFileSync(new URL('../../drizzle/0036_b20_level_fit.sql', import.meta.url), 'utf8');
  const insert = file.split('--> statement-breakpoint').at(-1)!.trim().replace(/;$/, '');
  await db.execute(sql.raw(`${insert} AND "user_id" = '${l.sub}'`));
  const [tenth] = (await db.execute(sql`select created_at from review_events where user_id = ${l.sub} order by created_at offset 9 limit 1`)).rows;
  expect((await db.execute(sql`select kind, about, state, count_from from kai_notices where user_id = ${l.sub}`)).rows).toEqual([{ kind: 'fit', about: 'first_round', state: 'closed', count_from: tenth!.created_at }]);
  expect(await l.notice()).toBe(null); // never read now
  expect(await l.changes()).toEqual([]);
  // A learner with fewer gets nothing from it.
  const m = await learner();
  await m.swipeNew([['got_it', 9]]);
  await db.execute(sql.raw(`${insert} AND "user_id" = '${m.sub}'`));
  expect(await m.rows()).toEqual([]);
}, 180_000);
