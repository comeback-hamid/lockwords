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
import type { UseItInput, UseItJudge } from '../../src/llm/use-it.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Build 18 (Hamid, 2026-12-09, feedback items 110 and 112), with the real database.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-practice-b18-`);
writeFileSync(`${dir}/en-b2-c1.json`, JSON.stringify(makeTemplate('en-b2-c1', 6, 20)));

const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const cards = createCardsStore(db);
const deps: PlanDeps = { plan, pictures, sheetMaker: fixtureSheetMaker(), templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };
const DAY = 86_400_000;
let now = new Date('2026-12-02T10:00:00Z');
const judged: UseItInput[] = [];
const judge: UseItJudge = { check: fixtureUseItJudge.check, short: async (input) => (judged.push(input), fixtureUseItJudge.short!(input)) };
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;
beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), widget: createWidgetStore(db), useItJudge: judge, reviewNow: () => now });
  signIn = async (sub) => {
    const token = await t.token({ sub });
    return async (path, method = 'GET', body) => app.request(path, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC', 'X-Practice': '3' }, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(() => pool.end());

type Check = { id: string; type: string; prompt: string; options: string[] };
type Round = { items: { kind: string; card: { id: string; word: string }; check?: Check }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;

test('110 and 112: a B2 learner whose own language is Persian, with no chat language saved', async () => {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', { learningLanguage: 'en', nativeLanguage: 'fa', level: 'advanced', knownWords: 4000, cefr: 'B2', goal: 'travel', goalOther: null, interests: [], wordsPerDay: 5 })).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);

  // 112: every option of every pick the meaning made for this learner is 5 words at most. The card's own meaning is
  // longer ("Something people often say or use."), so the right option is its short form.
  const made = await db.execute<{ options: string[]; answer: number; options_in: string }>(sql`select q.options, q.answer, q.options_in from quick_checks q join cards c on c.id = q.card_id join decks d on d.id = c.deck_id where d.user_id = ${sub} and q.type = 'meaning'`);
  expect(made.rows.length).toBeGreaterThan(0);
  for (const row of made.rows) {
    expect(row.options_in).toBe('target');
    expect(row.options).toHaveLength(3);
    for (const option of row.options) expect(option.trim().split(/\s+/).length).toBeLessThanOrEqual(5);
    expect(row.options[row.answer]).toBe('Something people often say');
  }

  // 110: Make a sentence. Kai is asked to answer in the learned language (`chat: 'target'`), never in Persian.
  const first = await json<Round>(me('/v1/review'));
  for (const item of first.items) {
    now = new Date(now.getTime() + 1000);
    if (item.kind === 'card') await me(`/v1/cards/${item.card.id}/swipe`, 'POST', { direction: 'got_it' });
    else await me(`/v1/checks/${item.check!.id}/answer`, 'POST', { choice: 0 });
  }
  await db.execute(sql`update cards set stage = 4 where id in (select card_id from review_events where user_id = ${sub})`);
  now = new Date(now.getTime() + 3 * DAY);
  const sentence = (await json<Round>(me('/v1/review'))).items.find((i) => i.check?.type === 'sentence')!.check!;
  expect((await me(`/v1/checks/${sentence.id}/answer`, 'POST', { choice: 0, text: `I like the ${sentence.prompt} a lot.` })).status).toBe(200);
  expect(judged).toHaveLength(1);
  expect(judged[0]).toMatchObject({ learningLanguage: 'en', nativeLanguage: 'fa', chat: 'target' });
  // Nothing was saved as their chat language: the level alone decided.
  expect(await db.execute(sql`select chat_language from profiles where user_id = ${sub}`).then((r) => r.rows[0])).toEqual({ chat_language: null });
}, 30_000);
