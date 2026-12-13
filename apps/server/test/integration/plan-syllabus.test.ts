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
import { fixturePlanTexts } from '../../src/llm/plan-texts.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor, type PlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Low-level plans follow a teacher's syllabus (Hamid, 2026-12-13; src/plan/syllabus.ts). The cousin's case on the real
// database: A1, a student of electrical power engineering who asks for words of his major. The draft is in the
// teacher's order; Kai's answers make a theme deck, which must not be deck 1; the judge sees A1 decks as a teacher.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);

let tailor: PlanTailor = fixturePlanTailor;
const judged: string[] = [];
const plan = createLearnerPlanStore(db);
// The server as it runs since 2026-12-08: no template reader, so every plan is made live.
const deps: PlanDeps = {
  plan, pictures: createPicturesStore(db), sheetMaker: fixtureSheetMaker(), checkMaker: fixtureQuickCheckMaker, contentMaker: fixtureContentMaker, texts: fixturePlanTexts,
  tailor: { tailor: (i) => tailor.tailor(i), skeleton: (i) => tailor.skeleton(i) },
  level: { judge: async ({ deck }) => (judged.push(deck.title), []) },
  draftWait: { everyMs: 20, maxMs: 3000 },
};
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards: createCardsStore(db), pictures: deps.pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps) });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(async () => {
  await pool.end();
});

const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const words = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => ({ text: `${prefix} ${i + 1}`, kind: 'word', band: 'easy' }));
const spares = (prefix: string) => Array.from({ length: 5 }, (_, i) => ({ text: `${prefix} spare ${i + 1}`, kind: 'word' }));
const deck = (title: string, core: number, theme = false) => ({ title, situation: 's', items: words(title, 12), spares: spares(title), core, theme });

test('A1 + "words for my major": deck 1 is the first core topic, the major is a late theme deck; the teacher check runs off the plan\'s critical path', async () => {
  tailor = {
    // The draft, in the teacher's order (the real writer is told so, and placeCore makes sure).
    skeleton: async () => ({ sentence: null, decks: [deck('Meeting people', 1), deck('Numbers and time', 2), deck('My family', 3), deck('At home', 4)] }),
    // Kai's answers: the model writes a deck for the major and tags it as a theme deck.
    tailor: async () => ({ firstDeck: { ...deck('Power engineering', 0), theme: undefined }, order: [1, 2, 3, 4], titleTranslations: [] }),
  };
  const me = await signIn(crypto.randomUUID());
  const profile = { learningLanguage: 'en', nativeLanguage: 'fa', level: 'beginner', knownWords: 500, cefr: 'A1', goal: 'school', goalOther: null, interests: [] };
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await me('/v1/plan/draft', 'POST')).status).toBe(202);
  expect((await me('/v1/profile/chat', 'PUT', { name: 'Reza', occupation: 'student of electrical power engineering', firstWords: 'words for my major' })).status).toBe(200);
  expect((await json<{ state: string }>(me('/v1/plan', 'POST'))).state).toBe('ready');
  const titles = (await json<{ decks: { title: string }[] }>(me('/v1/plan'))).decks.map((d) => d.title);
  expect(titles).toEqual(['Meeting people', 'Numbers and time', 'My family', 'At home', 'Power engineering']);
  // Plan making at A1 waits for no judge (it would add a Fable call, about 5 to 12 s, to "Making your plan"): deck 1
  // is a core deck written without the theme, prepared with the plan and never judged. Decks 2 and 3 get the teacher
  // check when they are prepared, in the background (src/plan/prepare.ts), and so does the theme deck later.
  expect(judged).not.toContain('Meeting people');
  expect(judged).toEqual(expect.arrayContaining(['Numbers and time', 'My family']));
});
