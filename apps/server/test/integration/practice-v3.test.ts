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
import { createWidgetStore } from '../../src/db/widget.js';
import { loadEnv } from '../../src/env.js';
import { fixtureSheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureUseItJudge } from '../../src/llm/fixture.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// V3 batch 3 (Hamid, 2026-12-08): Spell it (A0–A2) and Make a sentence (B1 and up), only for an app that sends
// `X-Practice: 3`. An older app keeps pick the meaning and fill the gap.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-practice-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));
writeFileSync(`${dir}/en-b1-b2.json`, JSON.stringify(makeTemplate('en-b1-b2', 6, 20)));

const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const cards = createCardsStore(db);
const deps: PlanDeps = { plan, pictures, sheetMaker: fixtureSheetMaker(), templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };
const DAY = 86_400_000;
let now = new Date('2026-12-02T10:00:00Z');
type Call = (path: string, method?: string, body?: unknown, v3?: boolean) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;
beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), widget: createWidgetStore(db), useItJudge: fixtureUseItJudge, reviewNow: () => now });
  signIn = async (sub) => {
    const token = await t.token({ sub });
    return async (path, method = 'GET', body, v3 = false) => {
      const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC', ...(v3 ? { 'X-Practice': '3' } : {}) };
      return app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    };
  };
}, 30_000);
afterAll(() => pool.end());

type Check = { id: string; type: string; prompt: string; options: string[]; word?: string };
type Round = { items: { kind: string; card: { id: string; word: string }; check?: Check }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const checksOf = (r: Round) => r.items.filter((i) => i.kind === 'check').map((i) => i.check!);

// A learner whose first round is swiped Got it, then `stage` set and the words due 3 days later.
async function learnerAt(level: string, cefr: string, stage: number) {
  now = new Date('2026-12-02T10:00:00Z');
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', { learningLanguage: 'en', nativeLanguage: 'es', level, knownWords: 1800, cefr, goal: 'travel', goalOther: null, interests: [], wordsPerDay: 5 })).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const first = await json<Round>(me('/v1/review'));
  for (const item of first.items) {
    now = new Date(now.getTime() + 1000);
    if (item.kind === 'card') await me(`/v1/cards/${item.card.id}/swipe`, 'POST', { direction: 'got_it' });
    else await me(`/v1/checks/${item.check!.id}/answer`, 'POST', { choice: 0 });
  }
  await db.execute(sql`update cards set stage = ${stage} where id in (select card_id from review_events where user_id = ${sub})`);
  now = new Date(now.getTime() + 3 * DAY);
  return me;
}

// Item 107 follow-up (2026-12-09): Spell it starts at stage 1 for A2 (it was stage 2).
test('A2: a word at stage 1 comes as Spell it for a V3 app, as pick the meaning for an older app; spelled right moves it up', async () => {
  const me = await learnerAt('some_basics', 'A2', 1);
  const old = checksOf(await json<Round>(me('/v1/review')));
  expect(old.length).toBeGreaterThan(0);
  expect(old.every((c) => c.type === 'meaning')).toBe(true);
  const v3 = checksOf(await json<Round>(me('/v1/review', 'GET', undefined, true)));
  expect(v3.length).toBeGreaterThan(0);
  expect(v3.every((c) => c.type === 'spell')).toBe(true);
  const spell = v3[0]!;
  expect(spell.options).toEqual([]);
  expect(spell.prompt).toMatch(/^word 1-/); // the word: the app plays it and never shows it
  expect((await me(`/v1/checks/${spell.id}/answer`, 'POST', { choice: 0 })).status).toBe(400); // no text
  expect(await json(me(`/v1/checks/${spell.id}/answer`, 'POST', { choice: 0, text: spell.prompt.toUpperCase() }))).toEqual({ correct: true, stage: 2 });
  // Once a V3 app was seen, the learner keeps the ladder.
  expect(checksOf(await json<Round>(me('/v1/review'))).every((c) => c.type === 'spell')).toBe(true);
  const other = checksOf(await json<Round>(me('/v1/review', 'GET', undefined, true)))[0];
  if (other) expect(await json(me(`/v1/checks/${other.id}/answer`, 'POST', { choice: 0, text: 'wrod' }))).toMatchObject({ correct: false, stage: 1 }); // wrong = Hard: the word keeps its stage (item 107)
});

// Content test 2026-12-10 (decided for Hamid by the lead session): an A2 learner was asked to spell "Nice to see you
// again". Spell it is only for items of 1 or 2 words; a longer item gets pick the meaning or fill the gap instead.
test('A2: Spell it only for items of 1 or 2 words; a longer phrase gets another check, also when its Spell it row exists', async () => {
  const me = await learnerAt('some_basics', 'A2', 1);
  const withCard = (r: Round) => r.items.filter((i) => i.kind === 'check').map((i) => ({ ...i.check!, cardId: i.card.id }));
  const before = withCard(await json<Round>(me('/v1/review', 'GET', undefined, true)));
  expect(before.length).toBeGreaterThan(0);
  expect(before.every((c) => c.type === 'spell')).toBe(true); // the Spell it rows are made now, for every word
  const long = before[0]!.cardId;
  await db.execute(sql`update cards set word = 'nice to see you again' where id = ${long}`);
  await db.execute(sql`update quick_checks set prompt = 'nice to see you again' where card_id = ${long} and type = 'spell'`);
  const after = withCard(await json<Round>(me('/v1/review', 'GET', undefined, true)));
  const ofLong = after.filter((c) => c.cardId === long);
  expect(ofLong.length).toBe(1);
  expect(ofLong[0]!.type).toBe('meaning');
  expect(after.filter((c) => c.cardId !== long).every((c) => c.type === 'spell')).toBe(true);
});

test('B1: a word at stage 4 comes as Make a sentence; Kai\'s short verdict comes back with the answer', async () => {
  const me = await learnerAt('intermediate', 'B1', 4);
  const v3 = checksOf(await json<Round>(me('/v1/review', 'GET', undefined, true)));
  expect(v3.length).toBeGreaterThan(0);
  expect(v3.every((c) => c.type === 'sentence')).toBe(true);
  const a = v3[0]!;
  expect(await json(me(`/v1/checks/${a.id}/answer`, 'POST', { choice: 0, text: `I like the ${a.prompt} a lot.` }))).toEqual({ correct: true, stage: 5, feedback: { good: true, verdict: 'Great! 👍', fix: null, tip: null } });
  // Build 12 (99): a tiny slip (no capital letter) is still great, with no fix. A real grammar problem is still good,
  // with one short line (`tip`) and the sentence said right (`fix`); a sentence without the word is wrong (a Hard).
  const other = await learnerAt('advanced', 'B2', 4);
  const b = checksOf(await json<Round>(other('/v1/review', 'GET', undefined, true)))[0]!;
  expect(b.type).toBe('sentence');
  expect(await json(other(`/v1/checks/${b.id}/answer`, 'POST', { choice: 0, text: `we was at the ${b.prompt}` }))).toMatchObject({ correct: true, feedback: { good: true, verdict: 'Almost! 💪', tip: 'Use **were**, not **was**.', fix: `we were at the ${b.prompt}` } });
  const slip = await learnerAt('advanced', 'B2', 4);
  const s = checksOf(await json<Round>(slip('/v1/review', 'GET', undefined, true)))[0]!;
  expect(await json(slip(`/v1/checks/${s.id}/answer`, 'POST', { choice: 0, text: `the ${s.prompt} is here` }))).toMatchObject({ correct: true, feedback: { good: true, verdict: 'Great! 👍', fix: null, tip: null } });
  const third = await learnerAt('intermediate', 'B1', 4);
  const c = checksOf(await json<Round>(third('/v1/review', 'GET', undefined, true)))[0]!;
  expect(await json(third(`/v1/checks/${c.id}/answer`, 'POST', { choice: 0, text: 'I like apples.' }))).toEqual({ correct: false, stage: 4, feedback: { good: false, verdict: 'Next time, use the word 🙂', fix: null, tip: null } }); // build 18 (item 111): a poor sentence gets a kind "Next time, …" line. A first miss keeps the stage (item 107)
}, 15_000); // four learners are set up here: on CI this ran right at the 5 s limit and timed out twice (2026-12-09)
