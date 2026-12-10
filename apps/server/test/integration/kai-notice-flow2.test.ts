import { mkdtempSync, writeFileSync } from 'node:fs';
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

// Round 4 (docs/v2/round-4.md B): Kai's message flow 2, on the real database. Step 1 only tells; step 2 asks.
// The clock is set by the test. The plan change runs with the stand-in changer, in the call that starts it.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-notice2-`);
const seenByKai: KaiContext[] = [];
// Batch 0 (b0-content): the card picker's hook, called when a row starts watching.
const adjusted: [string, string][] = [];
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
  const kaiNotices = createKaiNotices({ store: createNoticeStore(db), planChanges, script, languages: (userId) => cards.languages(userId), nextCards: { adjust: async (userId, way) => void adjusted.push([userId, way]) }, now: () => now });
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
type Notice = { id: string; kind: string; step: number; part?: string; lines: Line[]; options?: { key: string; text: string; translation?: string }[]; changed?: string[]; changedTranslations?: string[]; planChanged?: { state: string; added: string[]; harder: number; changed: number; removed: string[] } };
type Round = { items: { kind: string; card: { id: string; stage: number; planted?: boolean } }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [], wordsPerDay: 15 };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function learner() {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const notice = async () => (await json<{ notice: Notice | null }>(me('/v1/kai/notice?flow=2'))).notice;
  const oldNotice = async () => (await json<{ notice: Notice | null }>(me('/v1/kai/notice'))).notice;
  // Swipes on new words, one after the other: `plan` says how many of each direction. 5 more new words when today's are used up.
  const swipeNew = async (plan: [string, number][]) => {
    for (const [direction, count] of plan) {
      for (let done = 0, tries = 0; done < count; ) {
        const fresh = (await json<Round>(me('/v1/review'))).items.filter((i) => i.kind === 'card' && i.card.planted === false); // item 107: a new word is one that is not planted (a seed has stage 0 too)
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
  return { sub, me, notice, oldNotice, noticeSoon, swipeNew, rows };
}

const reply = (l: { me: Call }, id: string, body: unknown) => l.me(`/v1/kai/notice/${id}/reply`, 'POST', body);

// Build 18 (Hamid, 2026-12-09, item 115): Kai needs 20 swipes on new words with a clear sign (8 Too easy, or 10 Hard).
// Batch 0 (Hamid, 2026-12-08): Kai speaks (it was: after one round, 10 new words) about the next 10 cards, and the plan never
// changes. These tests were the round 4 story (20 words, then a step-2 question and a plan change); they now check
// the same message chat with the new rule.
test('flow 2, too easy: Kai only tells, with one casual button; opening it starts the watch; after the next 10 cards the watch ends with no plan change', async () => {
  const l = await learner();
  await l.swipeNew([['too_easy', 8], ['got_it', 12]]);
  const told = (await l.noticeSoon())!;
  expect(told).toEqual({
    id: expect.any(String),
    kind: 'easy',
    step: 1,
    part: 'tell',
    lines: [{ text: 'These words look **easy** for you 😄 I’m watching, and I’ll make your next **10 cards** a bit harder.', translation: expect.stringMatching(/^ES These/) }],
    options: [{ key: 'ok', text: 'Cool, I’ll keep swiping 👍', translation: 'ES Cool, I’ll keep swiping 👍' }],
  });
  // An old build sees the same message the round-2 way.
  expect(await l.oldNotice()).toMatchObject({ id: told.id, step: 1, options: [{ key: 'yes' }, { key: 'no' }] });
  expect((await reply(l, told.id, { key: 'yes' })).status).toBe(409); // too easy has no yes
  expect((await reply(l, told.id, { key: 'maybe' })).status).toBe(400);
  expect((await reply(l, crypto.randomUUID(), { key: 'ok' })).status).toBe(404);
  // Opened = seen: Kai watches the next 10 cards from now. Nothing changed.
  now = new Date(now.getTime() + 1000);
  expect((await l.me(`/v1/kai/notice/${told.id}/seen`, 'POST')).status).toBe(204);
  expect(await json(reply(l, told.id, { key: 'ok' }))).toEqual({ lines: [] }); // the button after it: nothing more
  expect(await l.notice()).toBe(null);
  expect(await l.rows()).toEqual([{ kind: 'easy', step: 1, state: 'watching' }]);
  expect(adjusted.filter(([u]) => u === l.sub)).toEqual([[l.sub, 'harder']]); // once: the next 10 cards get harder
  expect((await l.me(`/v1/kai/notice/${told.id}/answer`, 'POST', { key: 'yes' })).status).toBe(409); // the old answer route: not for flow 2

  // The next 10 cards are still easy: the watch ends, quietly. No question, no plan change, 7 quiet days.
  now = new Date(now.getTime() + DAY);
  await l.swipeNew([['got_it', 6], ['too_easy', 4]]);
  await wait(300);
  expect(await l.notice()).toBe(null);
  expect(await l.rows()).toEqual([{ kind: 'easy', step: 1, state: 'closed' }]);
  expect(await db.execute(sql`select 1 from plan_changes where user_id = ${l.sub}`)).toMatchObject({ rowCount: 0 });
  const [quiet] = (await db.execute(sql`select quiet_until from kai_notices where user_id = ${l.sub}`)).rows;
  expect(new Date(String(quiet!.quiet_until)).getTime()).toBeGreaterThan(now.getTime() + 6 * DAY);
}, 180_000);

test('flow 2, too hard: Kai asks to make the next 10 cards easier; seeing it starts nothing; a yes watches, a no is quiet for 7 days', async () => {
  const l = await learner();
  await l.swipeNew([['hard', 10], ['got_it', 10]]);
  const asked = (await l.noticeSoon())!;
  expect(asked).toEqual({
    id: expect.any(String),
    kind: 'hard',
    step: 1,
    part: 'ask',
    lines: [{ text: 'These words look **hard** right now 😅 Shall I make your next **10 cards** a bit easier?', translation: expect.stringMatching(/^ES /) }],
    options: [
      { key: 'yes', text: 'Yes, easier please', translation: 'ES Yes, easier please' },
      { key: 'no', text: 'No, I like a challenge', translation: 'ES No, I like a challenge' },
    ],
  });
  expect((await l.me(`/v1/kai/notice/${asked.id}/seen`, 'POST')).status).toBe(204);
  expect((await l.notice())!.id).toBe(asked.id); // seen: it stays until it is answered
  expect((await reply(l, asked.id, { key: 'ok' })).status).toBe(409);
  expect(adjusted.filter(([u]) => u === l.sub)).toEqual([]); // asked, not answered: nothing changes yet
  now = new Date(now.getTime() + 1000);
  expect(await json(reply(l, asked.id, { key: 'yes' }))).toEqual({ lines: [{ text: 'Done! Your next **10 cards** will be easier 🌱 Keep swiping.', translation: expect.stringMatching(/^ES Done!/) }] });
  expect((await reply(l, asked.id, { key: 'no' })).status).toBe(409); // answered
  expect(await l.notice()).toBe(null);
  expect(await l.rows()).toEqual([{ kind: 'hard', step: 1, state: 'watching' }]);
  expect(adjusted.filter(([u]) => u === l.sub)).toEqual([[l.sub, 'easier']]);
  expect(await db.execute(sql`select 1 from plan_changes where user_id = ${l.sub}`)).toMatchObject({ rowCount: 0 });

  const m = await learner();
  await m.swipeNew([['hard', 10], ['got_it', 10]]);
  const second = (await m.noticeSoon())!;
  now = new Date(now.getTime() + 1000);
  expect(await json(reply(m, second.id, { key: 'no' }))).toEqual({ lines: [{ text: 'Love it! 💪 We keep going as we are.', translation: 'ES Love it! 💪 We keep going as we are.' }] });
  expect(await m.notice()).toBe(null);
  const [no] = (await db.execute(sql`select state, quiet_until from kai_notices where id = ${second.id}`)).rows;
  expect(no!.state).toBe('closed');
  expect(adjusted.filter(([u]) => u === m.sub)).toEqual([]); // a no changes nothing
  expect(new Date(String(no!.quiet_until)).getTime()).toBe(now.getTime() + 7 * DAY);
}, 240_000);

test('flow 2: text typed in the message chat goes to the Kai chat with the message as context, and answers the question', async () => {
  const l = await learner();
  await l.swipeNew([['hard', 10], ['got_it', 10]]);
  const asked = (await l.noticeSoon())!;
  const before = seenByKai.length;
  const turn = await l.me('/v1/kai/chat/turns', 'POST', { text: 'A bit easier, but only the work words', noticeId: asked.id });
  expect(turn.status).toBe(200);
  const ctx = seenByKai.slice(before).at(-1)!;
  expect(ctx.userText).toBe('A bit easier, but only the work words');
  expect(ctx.history.at(-1)).toEqual({ from: 'kai', text: asked.lines[0]!.text });
  expect(await l.notice()).toBe(null); // answered
  const [row] = (await db.execute(sql`select state, quiet_until from kai_notices where id = ${asked.id}`)).rows;
  expect(row!.state).toBe('closed');
  expect(row!.quiet_until).not.toBe(null);
  // A notice id that is not open any more: a normal turn, nothing else.
  const again = seenByKai.length;
  expect((await l.me('/v1/kai/chat/turns', 'POST', { text: 'Thanks', noticeId: asked.id })).status).toBe(200);
  expect(seenByKai.slice(again).at(-1)!.history.at(-1)?.text).not.toBe(asked.lines[0]!.text);
  expect((await l.me('/v1/kai/chat/turns', 'POST', { text: 'Hi', noticeId: 'not-an-id' })).status).toBe(200);
}, 180_000);

// Build 12 (95), Kai is one chat: Kai's round message and the learner's answer join the Kai thread.
test('Kai is one chat: a typed or tapped answer to the message joins the Kai thread, with the message before it, said once', async () => {
  type Chat = { messages: { from: string; text: string; source?: string }[] };
  // Typed: Kai's message, the text, Kai's answer.
  const typed = await learner();
  await typed.swipeNew([['hard', 10], ['got_it', 10]]);
  const asked = (await typed.noticeSoon())!;
  expect((await typed.me('/v1/kai/chat/turns', 'POST', { text: 'A bit easier please', noticeId: asked.id })).status).toBe(200);
  const a = (await json<Chat>(typed.me('/v1/kai/chat'))).messages;
  expect(a.slice(0, 2).map((m) => [m.from, m.text, m.source])).toEqual([['kai', asked.lines.map((l) => l.text).join('\n'), 'notice'], ['user', 'A bit easier please', undefined]]);
  expect(a.length).toBeGreaterThanOrEqual(3);

  // Tapped, with the option's text (build 13 apps): Kai's message, the option, Kai's reply.
  const tapped = await learner();
  await tapped.swipeNew([['hard', 10], ['got_it', 10]]);
  const hard = (await tapped.noticeSoon())!;
  const yes = hard.options!.find((o) => o.key === 'yes')!;
  const answer = await json<{ lines: Line[] }>(reply(tapped, hard.id, { key: 'yes', text: yes.text }));
  const b = (await json<Chat>(tapped.me('/v1/kai/chat'))).messages;
  expect(b.map((m) => [m.from, m.text, m.source])).toEqual([['kai', hard.lines.map((l) => l.text).join('\n'), 'notice'], ['user', yes.text, 'notice'], ...answer.lines.map((l) => ['kai', l.text, 'notice'])]);

  // An app before build 13 sends no text: the answer works as before and nothing joins the thread.
  const old = await learner();
  await old.swipeNew([['hard', 10], ['got_it', 10]]);
  const n = (await old.noticeSoon())!;
  expect((await reply(old, n.id, { key: 'no' })).status).toBe(200);
  expect((await json<Chat>(old.me('/v1/kai/chat'))).messages).toEqual([]);
}, 180_000);
