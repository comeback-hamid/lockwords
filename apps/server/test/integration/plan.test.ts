import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { sql } from 'drizzle-orm';
import { PgBoss } from 'pg-boss';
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
import { fixtureSheetMaker, type SheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTexts, type PlanTexts } from '../../src/llm/plan-texts.js';
import { fixturePlanTailor, type PlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker, type CardContentMaker } from '../../src/plan/card-content.js';
import { createQueuedPlanJobs, inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// V2 plan on the real database: make it, read it, change it, and keep the next two decks prepared.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-plan-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));
writeFileSync(`${dir}/en-b2-c1-work.json`, JSON.stringify(makeTemplate('en-b2-c1-work', 4, 20)));

// The makers are read on every call, so a test can swap them.
let tailor: PlanTailor = fixturePlanTailor;
let contentMaker: CardContentMaker = fixtureContentMaker;
let texts: PlanTexts = fixturePlanTexts;
const goodSheets = fixtureSheetMaker();
let sheetMaker: SheetMaker = goodSheets;
const later: { deckId: string; afterMs: number }[] = []; // the next picture tries the jobs were asked to plan
const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const deps: PlanDeps = {
  plan, pictures, sheetMaker: { sheet: (...a) => sheetMaker.sheet(...a) }, picturesLater: (deckId, afterMs) => void later.push({ deckId, afterMs }), templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker,
  tailor: { tailor: (i) => tailor.tailor(i), skeleton: (i) => tailor.skeleton(i) },
  contentMaker: { content: (...a) => contentMaker.content(...a) },
  texts: { translate: (i) => texts.translate(i) },
};
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string, queued?: boolean | 'live') => Promise<Call>;
const boss = new PgBoss(env.DATABASE_URL);

beforeAll(async () => {
  const t = await makeTestKeys();
  await boss.start();
  const stores = { keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards: createCardsStore(db), pictures, learnerPlan: plan };
  const inline = createApp({ ...stores, planJobs: inlinePlanJobs(deps) });
  const queued = createApp({ ...stores, planJobs: await createQueuedPlanJobs(boss, deps) });
  // The server as it runs since 2026-12-08: no template reader, so every plan is made live.
  const liveDeps: PlanDeps = { ...deps, templates: undefined };
  const live = createApp({ ...stores, planJobs: inlinePlanJobs(liveDeps) });
  signIn = async (sub, real = false) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json' };
    return async (path, method = 'GET', body) => (real === 'live' ? live : real ? queued : inline).request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(async () => {
  await boss.stop();
  await pool.end();
});

type PlanDeck = { id: string; position: number; title: string; titleTranslation: string | null; kind: string; wordCount: number; state: string; pictureUrl?: string; stages: number[]; started: boolean };
type Plan = { goalWords: number; learnedWords: number; plantedWords?: number; sentence: string; deckCount: number; wordsPerDay: number; decks: PlanDeck[] };
type Status = { state: string; steps: { key: string; done: boolean }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
const ALL_DONE = ['pick', 'tailor', 'check', 'first_deck', 'pictures'].map((key) => ({ key, done: true }));

async function learner(over: Record<string, unknown> = {}, chat: Record<string, unknown> | null = { name: 'Maya', firstWords: 'ordering coffee' }, queued = false) {
  const sub = crypto.randomUUID();
  const me = await signIn(sub, queued);
  expect((await me('/v1/profile', 'PUT', { ...profile, ...over })).status).toBe(200);
  if (chat) expect((await me('/v1/profile/chat', 'PUT', chat)).status).toBe(200);
  return { sub, me };
}
const states = (p: Plan) => p.decks.map((d) => d.state);

test('the profile takes the V2 fields and the answers from the onboarding chat', async () => {
  const { sub, me } = await learner({ goal: 'exam', exam: 'ielts', wordsPerDay: 15, appLanguage: 'native' }, { name: 'Maya', occupation: 'nurse', targetDate: '2027-01-20', targetNote: 'band 7', firstWords: 'hospital words' });
  expect((await db.execute(sql`select goal, exam, words_per_day, app_language, name, occupation, target_date, target_note, first_words, interests from profiles where user_id = ${sub}`)).rows).toEqual([
    { goal: 'exam', exam: 'ielts', words_per_day: 15, app_language: 'native', name: 'Maya', occupation: 'nurse', target_date: '2027-01-20', target_note: 'band 7', first_words: 'hospital words', interests: [] },
  ]);
  expect((await me('/v1/profile', 'PUT', { ...profile, wordsPerDay: 7 })).status).toBe(400);
  expect((await me('/v1/profile', 'PUT', { ...profile, exam: 'driving' })).status).toBe(400);
  // The V1 app still sends its two fields.
  expect((await me('/v1/profile/chat', 'PUT', { name: 'Maya', chatLanguage: 'target' })).status).toBe(200);
  // Saving the profile again keeps the chat answers; a profile without wordsPerDay gets 10.
  expect((await json<{ wordsPerDay: number }>(me('/v1/profile', 'PUT', profile))).wordsPerDay).toBe(10);
  expect((await db.execute(sql`select occupation from profiles where user_id = ${sub}`)).rows).toEqual([{ occupation: 'nurse' }]);
});

test('no profile: no plan', async () => {
  const me = await signIn(crypto.randomUUID());
  expect((await me('/v1/plan', 'POST')).status).toBe(409);
  expect((await me('/v1/plan')).status).toBe(404);
  expect((await me('/v1/plan/status')).status).toBe(404);
});

test('make the plan: the template for the level, a personal first deck, the first three decks ready, the rest skeletons', async () => {
  const { sub, me } = await learner({ wordsPerDay: 5 });
  const made = await me('/v1/plan', 'POST');
  expect(made.status).toBe(202);
  expect(await made.json()).toEqual({ state: 'ready', steps: ALL_DONE });
  expect(await json<Status>(me('/v1/plan/status'))).toEqual({ state: 'ready', steps: ALL_DONE });
  expect((await db.execute(sql`select template_id from plans where user_id = ${sub}`)).rows).toEqual([{ template_id: 'en-a2-b1' }]);

  const p = await json<Plan>(me('/v1/plan'));
  expect(p).toMatchObject({ goalWords: 140, learnedWords: 0, sentence: 'You can reach B1.', deckCount: 7, wordsPerDay: 5 });
  expect(p.decks.map((d) => d.title)).toEqual(['For you: ordering coffee', 'Deck 1', 'Deck 2', 'Deck 3', 'Deck 4', 'Deck 5', 'Deck 6']);
  expect(p.decks.map((d) => d.position)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  expect(states(p)).toEqual(['ready', 'ready', 'ready', 'skeleton', 'skeleton', 'skeleton', 'skeleton']);
  expect(p.decks[0]).toMatchObject({ kind: 'plan', wordCount: 20, started: false, stages: Array(20).fill(0), pictureUrl: expect.stringMatching(/^http.+\/pictures\//) });
  expect(p.decks[3]).not.toHaveProperty('pictureUrl');
  // Walkthrough 2026-12-08, #4: the garden (one stage per word of every deck) adds up to the band's number.
  expect(p.decks.reduce((n, d) => n + d.stages.length, 0)).toBe(p.goalWords);

  // Asking again makes nothing new.
  expect(await json<Status>(me('/v1/plan', 'POST'))).toEqual({ state: 'ready', steps: ALL_DONE });
  expect((await json<Plan>(me('/v1/plan'))).deckCount).toBe(7);

  // A ready deck: every word has its card, a picture and two quick checks.
  type Deck = { state: string; status: string; cards: { id: string; word: string; translation: string; cardReady: boolean; imageUrl?: string }[] };
  const ready = await json<Deck>(me(`/v1/decks/${p.decks[1]!.id}`));
  expect(ready).toMatchObject({ state: 'ready', status: 'ready' });
  expect(ready.cards).toHaveLength(20);
  expect(ready.cards.every((c) => c.cardReady && c.translation && c.imageUrl)).toBe(true);
  expect(await json(me(`/v1/cards/${ready.cards[0]!.id}`))).toEqual({ id: ready.cards[0]!.id, word: 'word 1-1', translation: '≈ word 1-1', example: 'I use word 1-1 every day.', exampleTranslation: '≈ I use word 1-1 every day.', pictureUrl: expect.stringContaining('/pictures/'), stage: 0, planted: false, info: { pos: 'phrase', register: 'everyday', level: 'B1' } }); // info (2026-12-14): the word info line's codes
  expect((await db.execute(sql`select type, options_in, cardinality(options) as n from quick_checks where card_id = ${ready.cards[0]!.id} order by type`)).rows).toEqual([{ type: 'gap', options_in: 'target', n: 3 }, { type: 'meaning', options_in: 'native', n: 3 }]);
  expect(Number((await db.execute(sql`select count(*) as n from quick_checks q join cards c on c.id = q.card_id where c.deck_id = ${p.decks[1]!.id}`)).rows[0]!.n)).toBe(40);

  // A skeleton deck: the words only. No card opens; a word can still be removed.
  const skeleton = await json<Deck>(me(`/v1/decks/${p.decks[4]!.id}`));
  expect(skeleton).toMatchObject({ state: 'skeleton' });
  expect(skeleton.cards.map((c) => [c.word, c.cardReady])).toContainEqual(['word 4-1', false]);
  expect((await me(`/v1/cards/${skeleton.cards[0]!.id}`)).status).toBe(409);
  expect((await me(`/v1/cards/${skeleton.cards[0]!.id}`, 'DELETE')).status).toBe(204);
  expect((await json<Plan>(me('/v1/plan'))).decks[4]!.wordCount).toBe(19);
  // The spare words wait with the deck.
  expect((await db.execute(sql`select jsonb_array_length(spares) as n, situation from decks where id = ${p.decks[4]!.id}`)).rows).toEqual([{ n: 5, situation: 'When you need the words of deck 4.' }]);

  // Another learner sees none of it. The round has today's new words (5 a day here) of the first deck, not every ready word.
  const stranger = await signIn(crypto.randomUUID());
  expect((await stranger('/v1/plan')).status).toBe(404);
  expect((await stranger(`/v1/cards/${ready.cards[0]!.id}`)).status).toBe(404);
  expect((await json<{ cards: { word: string }[] }>(me('/v1/review'))).cards.map((c) => c.word)).toEqual(['my word 1', 'my word 2', 'my word 3', 'my word 4', 'my word 5']);
});

test('a learner who asked for nothing gets the template as it is; work at B2 gets the work template', async () => {
  const plain = await learner({}, null);
  await plain.me('/v1/plan', 'POST');
  expect((await json<Plan>(plain.me('/v1/plan'))).decks.map((d) => d.title)).toEqual(['Deck 1', 'Deck 2', 'Deck 3', 'Deck 4', 'Deck 5', 'Deck 6']);
  const work = await learner({ level: 'advanced', knownWords: 3400, cefr: 'B2', goal: 'work' }, null);
  await work.me('/v1/plan', 'POST');
  expect((await db.execute(sql`select template_id from plans where user_id = ${work.sub}`)).rows).toEqual([{ template_id: 'en-b2-c1-work' }]);
  // From B2 the meaning is in English and so are the options of "pick the meaning".
  expect((await db.execute(sql`select distinct q.options_in from quick_checks q join cards c on c.id = q.card_id join decks d on d.id = c.deck_id where d.user_id = ${work.sub} and q.type = 'meaning'`)).rows).toEqual([{ options_in: 'target' }]);
});

test('change the order: a deck moved up is prepared; a started deck cannot move; the list must be whole', async () => {
  const { me } = await learner({}, null);
  await me('/v1/plan', 'POST');
  const ids = (await json<Plan>(me('/v1/plan'))).decks.map((d) => d.id);
  const [a, b, c, d, e, f] = ids as [string, string, string, string, string, string];
  const moved = await me('/v1/plan/order', 'PUT', { deckIds: [a, f, b, c, d, e] });
  expect(moved.status).toBe(200);
  const p = (await moved.json()) as Plan;
  expect(p.decks.map((x) => x.title)).toEqual(['Deck 1', 'Deck 6', 'Deck 2', 'Deck 3', 'Deck 4', 'Deck 5']);
  expect(states(p)).toEqual(['ready', 'ready', 'ready', 'ready', 'skeleton', 'skeleton']); // Deck 6 was prepared; Deck 3 stays ready
  expect((await me('/v1/plan/order', 'PUT', { deckIds: [a, f, b] })).status).toBe(400);
  expect((await me('/v1/plan/order', 'PUT', { deckIds: [a, f, b, c, d, crypto.randomUUID()] })).status).toBe(400);

  // The learner swipes one word of the first deck: it is started and keeps its place.
  const first = await json<{ cards: { id: string }[] }>(me(`/v1/decks/${a}`));
  expect((await me(`/v1/cards/${first.cards[0]!.id}/swipe`, 'POST', { direction: 'easy' })).status).toBe(200);
  expect((await me('/v1/plan/order', 'PUT', { deckIds: [f, a, b, c, d, e] })).status).toBe(409);
  const after = await json<Plan>(me('/v1/plan'));
  // Item 107: the word is a seed (stage 0). `growth` tells it from the words not met yet (-1).
  expect(after.decks[0]).toMatchObject({ started: true, stages: Array(20).fill(0), growth: [0, ...Array(19).fill(-1)], planted: 1 });
  expect(after.plantedWords).toBe(1);
  expect(after.learnedWords).toBe(1);
  // Too easy does not count as learned; an undone swipe does not either.
  await me(`/v1/cards/${first.cards[1]!.id}/swipe`, 'POST', { direction: 'known' });
  expect((await json<Plan>(me('/v1/plan'))).learnedWords).toBe(1);
  expect((await json<Plan>(me('/v1/plan'))).decks[0]!.wordCount).toBe(20); // the Too easy word left the deck's count, and a spare word took its place (V2, stream B2)
});

test('remove a deck: it leaves the plan and the next one is prepared; a finished deck moves the window on', async () => {
  const { me } = await learner({}, null);
  await me('/v1/plan', 'POST');
  const before = await json<Plan>(me('/v1/plan'));
  const gone = await me(`/v1/plan/decks/${before.decks[1]!.id}`, 'DELETE');
  expect(gone.status).toBe(200);
  const p = (await gone.json()) as Plan;
  expect(p.decks.map((d) => d.title)).toEqual(['Deck 1', 'Deck 3', 'Deck 4', 'Deck 5', 'Deck 6']);
  expect([before.goalWords, p.goalWords]).toEqual([120, 100]); // 120 words, then 100: the number follows the plan
  expect(states(p)).toEqual(['ready', 'ready', 'ready', 'skeleton', 'skeleton']);
  expect((await me(`/v1/plan/decks/${before.decks[1]!.id}`, 'DELETE')).status).toBe(404);
  expect((await me(`/v1/plan/decks/${crypto.randomUUID()}`, 'DELETE')).status).toBe(404);

  // Every word of the first deck was met: the deck in use is now Deck 3, so Deck 5 is prepared on the next swipe.
  await db.execute(sql`update cards set stage = 1, last_reviewed_at = now(), due_at = now() + interval '1 day' where deck_id = ${p.decks[0]!.id}`);
  const next = await json<{ cards: { id: string }[] }>(me(`/v1/decks/${p.decks[1]!.id}`));
  expect((await me(`/v1/cards/${next.cards[0]!.id}/swipe`, 'POST', { direction: 'hard' })).status).toBe(200);
  // The swipe does not wait for the preparation. Wait for it up to 5 s: the pictures of the other decks are drawn in the
  // background at the same time (since 2026-12-05 in sheets of 4, so more work), which can make it slower in CI.
  const want = ['ready', 'ready', 'ready', 'ready', 'skeleton'];
  let now: string[] = [];
  for (let i = 0; i < 50; i++) {
    now = states(await json<Plan>(me('/v1/plan')));
    if (JSON.stringify(now) === JSON.stringify(want)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  expect(now).toEqual(want);
});

test('single-word decks come first, named by month; an own deck goes right after the deck in use', async () => {
  const { sub, me } = await learner({}, null);
  await me('/v1/plan', 'POST');
  const deck = async (kind: string, title: string, status: string, at: string) => {
    const id = crypto.randomUUID();
    await db.execute(sql`insert into decks (id, user_id, topic, title, reason, cefr, status, kind, created_at) values (${id}, ${sub}, ${title}, ${title}, 'r', 'A2', ${status}, ${kind}, ${at})`);
    await db.execute(sql`insert into cards (deck_id, position, word, translation, example, example_translation) values (${id}, 0, ${`w ${title}`}, 't', 'e', 'et')`);
    return id;
  };
  await deck('random', 'Random Words 2', 'ready', '2026-12-09T10:00:00Z');
  const r1 = await deck('random', 'Random Words 1', 'ready', '2026-12-02T10:00:00Z');
  await deck('topic', 'My own deck', 'ready', '2026-12-05T10:00:00Z');
  await deck('topic', 'An idea Kai showed', 'proposed', '2026-12-06T10:00:00Z'); // not made yet: not in the plan
  const p = await json<Plan>(me('/v1/plan'));
  expect(p.decks.map((d) => [d.title, d.kind])).toEqual([
    ['Random words · December', 'random'], ['Random words · December 2', 'random'],
    ['Deck 1', 'plan'], ['My own deck', 'own'], ['Deck 2', 'plan'], ['Deck 3', 'plan'], ['Deck 4', 'plan'], ['Deck 5', 'plan'], ['Deck 6', 'plan'],
  ]);
  expect(p.deckCount).toBe(9);
  expect(p.decks.map((d) => d.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  expect((await json<{ title: string }>(me(`/v1/decks/${r1}`))).title).toBe('Random words · December');
  // The own deck counts as one of the next two: only Deck 2 after it is kept ready (Deck 3 was ready from before).
  expect(states(p).slice(2)).toEqual(['ready', 'ready', 'ready', 'ready', 'skeleton', 'skeleton', 'skeleton']);
  // The order route names plan and own decks, not single-word decks.
  const ids = p.decks.filter((d) => d.kind !== 'random').map((d) => d.id);
  expect((await me('/v1/plan/order', 'PUT', { deckIds: ids })).status).toBe(200);
});

test('a learned language with no template: the model makes the skeleton, behind the same routes', async () => {
  const { sub, me } = await learner({ learningLanguage: 'es', nativeLanguage: 'en', level: 'brand_new', knownWords: null, cefr: null }, null);
  expect(await json<Status>(me('/v1/plan', 'POST'))).toEqual({ state: 'ready', steps: ALL_DONE });
  const p = await json<Plan>(me('/v1/plan'));
  expect(p.decks.map((d) => [d.title, d.wordCount, d.state])).toEqual([['Mazo 1', 10, 'ready'], ['Mazo 2', 10, 'ready'], ['Mazo 3', 10, 'ready'], ['Mazo 4', 10, 'skeleton']]);
  expect((await db.execute(sql`select template_id from plans where user_id = ${sub}`)).rows).toEqual([{ template_id: null }]);
});

test('Hamid, 2026-12-08: an English learner gets a live plan too. With no template reader the model makes the skeleton', async () => {
  const sub = crypto.randomUUID();
  const me = await signIn(sub, 'live');
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200); // English, A2: the en-a2-b1 template is on disk
  expect((await me('/v1/profile/chat', 'PUT', { name: 'Maya', firstWords: 'ordering coffee' })).status).toBe(200);
  expect(await json<Status>(me('/v1/plan', 'POST'))).toEqual({ state: 'ready', steps: ALL_DONE });
  const p = await json<Plan>(me('/v1/plan'));
  expect(p.decks.map((d) => [d.title, d.wordCount, d.state])).toEqual([['Mazo 1', 20, 'ready'], ['Mazo 2', 20, 'ready'], ['Mazo 3', 20, 'ready'], ['Mazo 4', 20, 'skeleton']]);
  expect((await db.execute(sql`select template_id from plans where user_id = ${sub}`)).rows).toEqual([{ template_id: null }]);
});

test('the tailoring fails: the template is used as it is. The first deck fails: the plan says failed, and asking again finishes it', async () => {
  tailor = { ...fixturePlanTailor, tailor: async () => Promise.reject(new Error('model down')) };
  const one = await learner();
  expect(await json<Status>(one.me('/v1/plan', 'POST'))).toEqual({ state: 'ready', steps: ALL_DONE });
  expect((await json<Plan>(one.me('/v1/plan'))).decks[0]!.title).toBe('Deck 1');
  // A first deck that is not whole (too few words) is refused the same way.
  tailor = { ...fixturePlanTailor, tailor: async () => ({ firstDeck: { title: 'Thin', items: [{ text: 'one', kind: 'word', band: 'easy' }] } }) };
  const thin = await learner();
  await thin.me('/v1/plan', 'POST');
  expect((await json<Plan>(thin.me('/v1/plan'))).decks[0]!.title).toBe('Deck 1');
  tailor = fixturePlanTailor;

  contentMaker = { content: async () => Promise.reject(new Error('model down')) };
  const two = await learner();
  const failed = await json<Status>(two.me('/v1/plan', 'POST'));
  expect(failed.state).toBe('failed');
  expect(failed.steps.filter((s) => s.done).map((s) => s.key)).toEqual(['pick', 'tailor', 'check']);
  expect(states(await json<Plan>(two.me('/v1/plan')))).toEqual(Array(7).fill('skeleton')); // nothing half-made
  expect(Number((await db.execute(sql`select count(*) as n from quick_checks q join cards c on c.id = q.card_id join decks d on d.id = c.deck_id where d.user_id = ${two.sub}`)).rows[0]!.n)).toBe(0);
  contentMaker = fixtureContentMaker;
  expect(await json<Status>(two.me('/v1/plan', 'POST'))).toEqual({ state: 'ready', steps: ALL_DONE });
  const p = await json<Plan>(two.me('/v1/plan'));
  expect(p.deckCount).toBe(7); // the kept skeleton was used, not made twice
  expect(states(p).slice(0, 4)).toEqual(['ready', 'ready', 'ready', 'skeleton']);
});

test('the real queue: the answer comes at once, the steps move, and the next two decks are prepared in the background', async () => {
  const { me } = await learner({}, { name: 'Maya', firstWords: 'ordering coffee' }, true);
  const made = await me('/v1/plan', 'POST');
  expect(made.status).toBe(202);
  expect(['making', 'ready']).toContain(((await made.json()) as Status).state);
  expect((await me('/v1/plan', 'POST')).status).toBe(202); // two taps, one plan
  const until = async (check: () => Promise<boolean>) => {
    for (let i = 0; i < 150; i++) {
      if (await check()) return;
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error('never happened');
  };
  await until(async () => (await json<Status>(me('/v1/plan/status'))).state === 'ready');
  await until(async () => states(await json<Plan>(me('/v1/plan'))).slice(0, 4).join() === 'ready,ready,ready,skeleton');
  expect((await json<Plan>(me('/v1/plan'))).deckCount).toBe(7);
}, 60_000);

// docs/product.md 7.6: a learner whose app is in their own language reads the plan in it.
// These beginners tested A2 (Hamid 2026-12-13: a higher test wins), so their plan is A2 → B1, the journey this file's template has.
test('the plan in the learner\'s own language: the sentence follows the app language, every deck has its name translated', async () => {
  const { me } = await learner({ level: 'beginner', cefr: 'A2' }); // a beginner: the app is in their own language (Spanish)
  expect(await json<Status>(me('/v1/plan', 'POST'))).toEqual({ state: 'ready', steps: ALL_DONE });
  const p = await json<Plan>(me('/v1/plan'));
  expect(p.sentence).toBe('[es] You can reach B1.');
  expect(p.decks.map((d) => d.titleTranslation)).toEqual(p.decks.map((d) => `[es] ${d.title}`));
  expect(await json(me('/v1/review/home'))).toMatchObject({ fromDeckTitle: 'For you: ordering coffee', fromDeckTitleTranslation: '[es] For you: ordering coffee' });
  expect(await json(me(`/v1/decks/${p.decks[0]!.id}`))).toMatchObject({ title: 'For you: ordering coffee', titleTranslation: '[es] For you: ordering coffee' });

  // They switch the app to the learned language (Profile): the sentence is in it; the names keep their translation.
  expect((await me('/v1/profile', 'PUT', { ...profile, level: 'beginner', cefr: 'A2', appLanguage: 'target' })).status).toBe(200);
  const target = await json<Plan>(me('/v1/plan'));
  expect(target.sentence).toBe('You can reach B1.');
  expect(target.decks[1]!.titleTranslation).toBe('[es] Deck 1');

  // Above beginner the app follows the learned language, but the names are translated all the same.
  const other = await learner();
  await other.me('/v1/plan', 'POST');
  const q = await json<Plan>(other.me('/v1/plan'));
  expect(q.sentence).toBe('You can reach B1.');
  expect(q.decks.every((d) => d.titleTranslation === `[es] ${d.title}`)).toBe(true);
});

test('a plan made before this rule gets its translations the next time it is read; a failed call costs nothing', async () => {
  texts = { translate: async () => Promise.reject(new Error('model down')) };
  const { sub, me } = await learner({ level: 'beginner', cefr: 'A2' });
  expect(await json<Status>(me('/v1/plan', 'POST'))).toEqual({ state: 'ready', steps: ALL_DONE }); // the plan is ready all the same
  const before = await json<Plan>(me('/v1/plan'));
  expect(before.sentence).toBe('You can reach B1.');
  expect(before.decks.every((d) => d.titleTranslation === null)).toBe(true);

  texts = fixturePlanTexts;
  await db.execute(sql`update plans set texts_tried_at = null where user_id = ${sub}`); // a minute later
  let p = await json<Plan>(me('/v1/plan')); // reading starts the missing work, the answer does not wait
  for (let i = 0; i < 40 && p.decks.some((d) => !d.titleTranslation); i++) {
    await new Promise((r) => setTimeout(r, 50));
    p = await json<Plan>(me('/v1/plan'));
  }
  expect(p.sentence).toBe('[es] You can reach B1.');
  expect(p.decks.map((d) => d.titleTranslation)).toEqual(p.decks.map((d) => `[es] ${d.title}`));

  // Same two languages: nothing to translate, no call.
  texts = { translate: async () => Promise.reject(new Error('must not be called')) };
  const same = await learner({ nativeLanguage: 'en', level: 'beginner', cefr: 'A2' });
  await same.me('/v1/plan', 'POST');
  expect((await json<Plan>(same.me('/v1/plan'))).sentence).toBe('You can reach B1.');
  texts = fixturePlanTexts;
});

test('placing an own deck while deck names are saved never deadlocks (a V1 learner making a plan, found by the e2e flow)', async () => {
  // A learner with an own deck that has no place yet. Reading the plan places it (new positions for every deck); at the
  // same time the plan's texts job saves deck names. Both write the same deck rows in one transaction each.
  for (let round = 0; round < 6; round++) {
    const { sub, me } = await learner({}, null);
    await me('/v1/plan', 'POST');
    const own = crypto.randomUUID();
    await db.execute(sql`insert into decks (id, user_id, topic, title, reason, cefr, status, kind) values (${own}, ${sub}, 'Old deck', 'Old deck', 'r', 'A2', 'ready', 'topic')`);
    await db.execute(sql`insert into cards (deck_id, position, word, translation, example, example_translation, stage) values (${own}, 0, 'old', 't', 'e', 'et', 2)`);
    const rows = (await db.execute(sql`select id, title from decks where user_id = ${sub} and plan_state is not null order by position desc`)).rows as { id: string; title: string }[];
    await db.execute(sql`update decks set title_translation = null where user_id = ${sub}`);
    const titles = rows.map((r) => ({ id: r.id, title: r.title, titleTranslation: `≈ ${r.title}` }));
    const results = await Promise.allSettled([plan.decks(sub), plan.saveTexts(sub, { sentenceNative: null, titles }), plan.decks(sub)]);
    expect(results.filter((r) => r.status === 'rejected').map((r) => String((r as PromiseRejectedResult).reason?.cause ?? (r as PromiseRejectedResult).reason))).toEqual([]);
  }
}, 30_000); // 6 learners, each with a plan whose pictures are drawn in the background (sheets of 4 since 2026-12-05)

// docs/product.md 7.7 "Limits": the pictures of a deck that failed are drawn again by themselves.
test('the picture sheet of the first deck fails: the plan is ready all the same, and the pictures are drawn again later, with growing waits and an end', async () => {
  let calls = 0;
  sheetMaker = { sheet: async () => (calls++, Promise.reject(new Error('image model answered 429'))) };
  const { sub, me } = await learner({}, null);
  expect(await json<Status>(me('/v1/plan', 'POST'))).toEqual({ state: 'ready', steps: ALL_DONE });
  const first = (await json<Plan>(me('/v1/plan'))).decks[0]!;
  expect(first).toMatchObject({ state: 'ready' }); // a deck never waits for its pictures
  expect(first).not.toHaveProperty('pictureUrl');
  const row = async () => (await db.execute(sql`select pictures_status, pictures_tries, (select count(*)::int from cards c where c.deck_id = d.id and c.picture_id is not null) as drawn from decks d where id = ${first.id}`)).rows[0];
  expect(await row()).toEqual({ pictures_status: 'failed', pictures_tries: 1, drawn: 0 });
  expect(later.filter((l) => l.deckId === first.id)).toEqual([{ deckId: first.id, afterMs: 60_000 }]); // the next try is planned for a minute later
  // Waits for `want` sheet calls, and then for every run of this learner to close: a run is "making" until all its sheets
  // are answered (each tried twice) and saved. A fixed short pause was not enough on a busy machine (CI, 2026-12-09).
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const open = async () => ((await db.execute(sql`select count(*)::int as n from decks where user_id = ${sub} and pictures_status = 'making'`)).rows[0] as { n: number }).n;
  const settle = async (want: number) => {
    for (let i = 0; i < 200 && calls < want; i++) await pause(25);
    await pause(150); // a run that must not start has had the time to
    for (let i = 0; i < 200 && (await open()) > 0; i++) await pause(25);
  };
  const RUN = 10; // one run of a 20-word deck: 5 sheets of 4 (Hamid, 2026-12-05), each tried twice (a fast failure)
  const ago = (minutes: number, tries?: number) => db.execute(sql`update decks set pictures_tried_at = now() - make_interval(mins => ${minutes}), pictures_tries = coalesce(${tries ?? null}, pictures_tries) where user_id = ${sub} and pictures_status = 'failed'`);

  // Looking at the plan right away draws nothing: the first wait is a minute.
  const before = calls;
  await me('/v1/plan');
  await settle(before);
  expect(calls).toBe(before);

  // A minute later the model still fails: one more run for each failed deck (the deck in use and the next two), the next wait is 5 minutes.
  await ago(2);
  await me('/v1/plan');
  await settle(before + 3 * RUN);
  expect(calls).toBe(before + 3 * RUN);
  expect(await row()).toEqual({ pictures_status: 'failed', pictures_tries: 2, drawn: 0 });
  for (let i = 0; i < 40 && later.filter((l) => l.deckId === first.id).length < 2; i++) await pause(25); // planned right after the run closes
  expect(later.filter((l) => l.deckId === first.id).at(-1)).toEqual({ deckId: first.id, afterMs: 5 * 60_000 });
  await ago(2); // only 2 of the 5 minutes
  const mid = calls;
  await me('/v1/plan');
  await settle(mid);
  expect(calls).toBe(mid);

  // After 4 runs it is no longer tried by itself: only when the learner opens the deck, at most once an hour.
  await ago(120, 4);
  await me('/v1/plan');
  await me('/v1/review/home');
  await settle(mid);
  expect(calls).toBe(mid);
  expect((await me(`/v1/decks/${first.id}`)).status).toBe(200);
  await settle(mid + RUN);
  expect(calls).toBe(mid + RUN);
  expect(await row()).toEqual({ pictures_status: 'failed', pictures_tries: 5, drawn: 0 });
  await me(`/v1/decks/${first.id}`); // again within the hour: nothing
  await settle(mid + RUN);
  expect(calls).toBe(mid + RUN);

  // The model works again: the next open draws every picture, and the deck page has them.
  sheetMaker = goodSheets;
  await ago(61);
  await me(`/v1/decks/${first.id}`);
  for (let i = 0; i < 80 && (await row())!.pictures_status !== 'ready'; i++) await new Promise((r) => setTimeout(r, 50));
  expect(await row()).toEqual({ pictures_status: 'ready', pictures_tries: 6, drawn: 20 });
  expect((await json<Plan>(me('/v1/plan'))).decks[0]!.pictureUrl).toMatch(/\/pictures\//);

  // 8 runs and still nothing: it stops for good.
  sheetMaker = { sheet: async () => (calls++, Promise.reject(new Error('down'))) };
  await db.execute(sql`update decks set pictures_status = 'failed', pictures_tries = 8, pictures_tried_at = now() - interval '1 day' where id = ${first.id}`);
  const end = calls;
  await me(`/v1/decks/${first.id}`);
  await me('/v1/plan');
  await settle(end);
  expect(calls).toBe(end);

  // A run that died (the server stopped while drawing) left "making": after 15 minutes it is taken again.
  sheetMaker = goodSheets;
  await db.execute(sql`update cards set picture_id = null where deck_id = ${first.id}`);
  await db.execute(sql`update decks set pictures_status = 'making', pictures_tries = 1, pictures_tried_at = now() - interval '20 minutes' where id = ${first.id}`);
  await me('/v1/plan');
  for (let i = 0; i < 80 && (await row())!.pictures_status !== 'ready'; i++) await new Promise((r) => setTimeout(r, 50));
  expect(await row()).toEqual({ pictures_status: 'ready', pictures_tries: 2, drawn: 20 });
}, 15_000); // 9 picture runs, about 110 sheet calls: about 3 s, more on a busy machine
