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
import type { WordAsker } from '../../src/llm/ask-word.js';
import { fixtureSheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureUseItJudge, fixtureWordAsker } from '../../src/llm/fixture.js';
import { fixturePlanTexts } from '../../src/llm/plan-texts.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import type { PlanSentenceWriter, SentenceInput } from '../../src/plan/sentence.js';
import { readTemplates } from '../../src/plan/template.js';
import { createAccountStore } from '../../src/profile/account.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Round 2 on the real database (docs/v2/round-2.md parts 3 and 8): the goal answer and the plan sentence, and the
// examples Kai gave for a card.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-r2-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));

const asked: SentenceInput[] = [];
let sentence: PlanSentenceWriter = { write: async (i) => (asked.push(i), { sentence: 'Talk with clients without stress.', sentenceTranslation: 'Habla con clientes sin estrés.' }) };
let asker: WordAsker = fixtureWordAsker;
const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const cards = createCardsStore(db);
const deps: PlanDeps = { plan, pictures, sheetMaker: fixtureSheetMaker(), picturesLater: () => {}, templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker, texts: fixturePlanTexts, sentence: { write: (i) => sentence.write(i) } };
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), account: createAccountStore(db), useItJudge: fixtureUseItJudge, wordAsker: { ask: (i) => asker.ask(i) } });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(async () => {
  await pool.end();
});

const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'work', goalOther: null, interests: [] };
type Plan = { sentence: string; sentenceIn?: { learning: string; own?: string }; decks: { id: string; state: string }[] };
async function learner(chat: Record<string, unknown>, over: Record<string, unknown> = {}) {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', { ...profile, ...over })).status).toBe(200);
  expect((await me('/v1/profile/chat', 'PUT', chat)).status).toBe(200);
  return { sub, me };
}

test('the goal answer is kept next to the picked goal, and the plan sentence is written from it, not from the first words', async () => {
  asked.length = 0;
  const { sub, me } = await learner({ name: 'Maya', occupation: 'founder', goal: 'Talk with clients without stress', firstWords: 'Pitch to investors' });
  expect((await db.execute(sql`select goal, goal_answer, first_words from profiles where user_id = ${sub}`)).rows).toEqual([{ goal: 'work', goal_answer: 'Talk with clients without stress', first_words: 'Pitch to investors' }]);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatchObject({ goalAnswer: 'Talk with clients without stress', date: null, from: 'a2', to: 'b1' });
  expect(JSON.stringify(asked[0])).not.toMatch(/pitch|investor|founder/i);
  const p = (await (await me('/v1/plan')).json()) as Plan;
  expect(p.sentence).toBe('Talk with clients without stress.'); // the app is in the learned language at A2
  expect(p.sentenceIn).toEqual({ learning: 'Talk with clients without stress.', own: 'Habla con clientes sin estrés.' });
  // Saving the profile again (the learner goes back in onboarding) keeps the goal answer.
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await db.execute(sql`select goal_answer from profiles where user_id = ${sub}`)).rows).toEqual([{ goal_answer: 'Talk with clients without stress' }]);
});

test('an app build before round 2 sends no goal: the writer still gets the picked goal, the level and the date; a writer that is down gives the built-in sentence', async () => {
  asked.length = 0;
  const old = await learner({ name: 'Maya', targetDate: '2027-01-20', targetNote: 'job interview', firstWords: 'Pitch to investors' });
  expect((await old.me('/v1/plan', 'POST')).status).toBe(202);
  expect(asked[0]).toMatchObject({ goalAnswer: null, pickedGoal: 'work', date: '2027-01-20', dateFor: 'job interview' });
  const working = sentence;
  sentence = { write: async () => Promise.reject(new Error('model down')) };
  const down = await learner({ name: 'Maya', goal: 'Talk with clients', firstWords: 'Pitch to investors' });
  expect((await down.me('/v1/plan', 'POST')).status).toBe(202);
  expect(((await (await down.me('/v1/plan')).json()) as Plan).sentence).toBe('You can reach B1.');
  sentence = working;
});

test('examples Kai gave for a card are kept, never given twice, and go when the account is deleted', async () => {
  const { sub, me } = await learner({ name: 'Maya' });
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const p = (await (await me('/v1/plan')).json()) as Plan;
  const deck = (await (await me(`/v1/decks/${p.decks.find((d) => d.state === 'ready')!.id}`)).json()) as { cards: { id: string; example: string }[] };
  const card = deck.cards[0]!;
  const seen: (string[] | undefined)[] = [];
  asker = { ask: async (i) => (seen.push(i.avoid), fixtureWordAsker.ask(i)) };
  const lines: string[] = [];
  for (let n = 0; n < 3; n++) lines.push(((await (await me(`/v1/cards/${card.id}/ask`, 'POST', { question: 'Show me an example' })).json()) as { lines: string[] }).lines[0]!);
  expect(new Set(lines).size).toBe(3); // three asks in a row, three different examples
  const kept = await cards.examples!(card.id);
  expect(kept).toHaveLength(3);
  expect(seen[0]).toEqual([card.example]);
  expect(seen[2]).toEqual([card.example, kept[0], kept[1]]); // what was given before is read from the database
  asker = fixtureWordAsker;
  expect((await me('/v1/me', 'DELETE')).status).toBe(204);
  expect((await db.execute(sql`select count(*)::int as n from card_examples where card_id = ${card.id}`)).rows).toEqual([{ n: 0 }]);
  expect((await db.execute(sql`select count(*)::int as n from users where id = ${sub}`)).rows).toEqual([{ n: 0 }]);
});
