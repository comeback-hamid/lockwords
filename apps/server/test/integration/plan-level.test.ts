import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createDecksStore } from '../../src/db/decks.js';
import { createLearnerPlanStore } from '../../src/db/plan.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { loadEnv } from '../../src/env.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTexts } from '../../src/llm/plan-texts.js';
import { fixturePlanTailor, type PlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import type { LevelJudge } from '../../src/plan/level.js';
import { readTemplates } from '../../src/plan/template.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Round 3 part A on the real database: the level the plan is made for, the level check, and its step.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-plan-level-`);
const b2 = makeTemplate('en-b2-c1', 3, 20);
b2.decks[0]!.items[0] = { text: 'think', kind: 'word', band: 'easy' }; // a word among the 2,000 most common
writeFileSync(`${dir}/en-b2-c1.json`, JSON.stringify(b2));
// b20-level-fit: the "advanced, slipped to A1" learner now gets the B1 → B2 journey (the pick moved one level down).
const b1 = { ...makeTemplate('en-b1-b2', 3, 20) };
b1.decks[0]!.items[0] = { text: 'think', kind: 'word', band: 'easy' };
writeFileSync(`${dir}/en-b1-b2.json`, JSON.stringify(b1));
writeFileSync(`${dir}/en-a1-a2.json`, JSON.stringify(makeTemplate('en-a1-a2', 3, 12)));

let tailor: PlanTailor = fixturePlanTailor;
const judged: string[] = [];
const level: LevelJudge = {
  judge: async ({ deck }) => {
    judged.push(deck.title);
    return [{ text: deck.items[1]!.text, replacement: { text: 'touch base', kind: 'phrasal_verb' } }];
  },
};
const plan = createLearnerPlanStore(db);
const deps: PlanDeps = {
  plan, templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, contentMaker: fixtureContentMaker, texts: fixturePlanTexts, level,
  tailor: { tailor: (i) => tailor.tailor(i), skeleton: (i) => tailor.skeleton(i) },
};
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards: createCardsStore(db), learnerPlan: plan, planJobs: inlinePlanJobs(deps) });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(async () => {
  await pool.end();
});

type Status = { state: string; steps: { key: string; done: boolean }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
// The cause of 2026-12-05: "advanced", but page B of the word test was left empty (A1, about 950 words).
const advancedSlip = { learningLanguage: 'en', nativeLanguage: 'es', level: 'advanced', knownWords: 950, cefr: 'A1', goal: 'brain', goalOther: null, interests: [] };
async function learner(chat: Record<string, unknown>) {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', advancedSlip)).status).toBe(200);
  expect((await me('/v1/profile/chat', 'PUT', chat)).status).toBe(200);
  return { sub, me };
}
const words = async (sub: string, position: number) =>
  (await db.execute(sql`select c.word from cards c join decks d on d.id = c.deck_id where d.user_id = ${sub} and d.position = ${position} and c.removed_at is null order by c.position`)).rows.map((r) => r.word);

// b20-level-fit (Hamid, 2026-12-12) replaced "the self-rating wins": the pick moves one level toward the test.
test('an "advanced" learner whose word test slipped to A1 gets the B1 plan (one level down), not the A1 one', async () => {
  const { sub, me } = await learner({ name: 'Ana' }); // nothing asked first: the template is used as it is
  await me('/v1/plan', 'POST');
  expect((await db.execute(sql`select template_id from plans where user_id = ${sub}`)).rows).toEqual([{ template_id: 'en-b1-b2' }]);
  // The template deck lost "think" to its first spare. A template deck never goes to the judge.
  expect(await words(sub, 0)).toContain('spare 1-1');
  expect(await words(sub, 0)).not.toContain('think');
  expect(judged).toEqual([]);
});

test('the tailored first deck goes to the judge; the step "level" is sent only to an app that asks for it', async () => {
  tailor = {
    ...fixturePlanTailor,
    tailor: async ({ template }) => ({
      firstDeck: {
        title: 'For you: chess',
        situation: 'Talking about chess.',
        items: Array.from({ length: 20 }, (_, i) => ({ text: `chess phrase ${i + 1}`, kind: 'phrase', band: 'at_level' })),
        spares: Array.from({ length: 5 }, (_, i) => ({ text: `chess spare ${i + 1}`, kind: 'phrase' })),
      },
      order: template.decks.map((_, i) => i + 1),
      titleTranslations: [],
    }),
  };
  const { sub, me } = await learner({ name: 'Ana', firstWords: 'chess' });
  const made = await json<Status>(me('/v1/plan?with=level', 'POST'));
  expect(made.steps.map((s) => s.key)).toEqual(['pick', 'tailor', 'check', 'level', 'first_deck', 'pictures']);
  expect(made.steps.every((s) => s.done)).toBe(true);
  expect(judged).toEqual(['For you: chess']);
  const first = await words(sub, 0);
  expect(first.at(-1)).toBe('chess spare 1'); // a spare first, the judge's own word when the spares run out; at the end of the deck (2026-12-14; it took the old word's place)
  expect(first[1]).toBe('chess phrase 3');
  expect(first).not.toContain('chess phrase 2');
  // Older app builds do not know the step.
  expect((await json<Status>(me('/v1/plan/status'))).steps.map((s) => s.key)).toEqual(['pick', 'tailor', 'check', 'first_deck', 'pictures']);
  expect((await json<Status>(me('/v1/plan/status?with=level'))).steps.map((s) => s.key)).toContain('level');
  tailor = fixturePlanTailor;
});
