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
import { fixtureNextWordsMaker } from '../../src/llm/next-words.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { inlineNextCards } from '../../src/review/next-cards.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// V3 batch 0 (Hamid, 2026-12-08, F 23–25): "too easy" / "too hard" changes only the next 10 cards, never the plan.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-next-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));

const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const cards = createCardsStore(db);
const deps: PlanDeps = { plan, pictures, sheetMaker: fixtureSheetMaker(), templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };
const started: string[] = [];
const now = new Date('2026-12-02T10:00:00Z');
const nextCards = inlineNextCards({ plan, cards, wordsMaker: fixtureNextWordsMaker, contentMaker: fixtureContentMaker, checkMaker: fixtureQuickCheckMaker, wordPictures: { start: async (_d, c) => void started.push(`picture ${c}`) }, voices: { start: async (t) => void started.push(`voice ${'cardId' in t ? t.cardId : ''}`) }, now: () => now });

type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;
beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), widget: createWidgetStore(db), reviewNow: () => now });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(() => pool.end());

const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [], wordsPerDay: 5 };
type Plan = { decks: { id: string; title: string }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const deckWords = async (deckId: string) => (await db.execute(sql`select id, word, translation <> '' as has_content from cards where deck_id = ${deckId} and removed_at is null order by position`)).rows as { id: string; word: string; has_content: boolean }[];

test('too hard: the next 10 new words after today\'s round get easier words in place; met cards, decks and the plan stay', async () => {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const before = await json<Plan>(me('/v1/plan'));
  const round = await json<{ items: { kind: string; card: { id: string; word: string } }[] }>(me('/v1/review'));
  const today = round.items.filter((i) => i.kind === 'card').map((i) => i.card.word);
  expect(today).toEqual(['word 1-1', 'word 1-2', 'word 1-3', 'word 1-4', 'word 1-5']);
  const deck1 = before.decks[0]!.id;
  const firstIds = (await deckWords(deck1)).map((c) => c.id);
  const planBefore = (await db.execute(sql`select * from plans where user_id = ${sub}`)).rows;

  await nextCards.adjust(sub, 'easier'); // returns at once
  await nextCards.idle!();

  const after = await deckWords(deck1);
  expect(after.map((c) => c.id)).toEqual(firstIds); // each card keeps its place
  expect(after.map((c) => c.word)).toEqual([
    ...today, // today's round is on the phone already
    ...Array.from({ length: 10 }, (_, i) => `word 1-${i + 6} easy`),
    ...Array.from({ length: 5 }, (_, i) => `word 1-${i + 16}`),
  ]);
  expect(after.every((c) => c.has_content)).toBe(true);
  const checks = (await db.execute(sql`select c.word, count(q.id)::int as n from cards c left join quick_checks q on q.card_id = c.id where c.deck_id = ${deck1} and c.word like '%easy' group by c.word`)).rows as { n: number }[];
  expect(checks.every((r) => r.n > 0)).toBe(true);
  expect(started).toHaveLength(20); // a new picture and sound for each of the 10
  expect(await json<Plan>(me('/v1/plan'))).toEqual(before); // decks, titles and order stay
  expect((await db.execute(sql`select * from plans where user_id = ${sub}`)).rows).toEqual(planBefore);

  // "Too easy" later: the same next 10 (still unmet) get harder words; a word already used is never taken twice.
  await nextCards.adjust(sub, 'harder');
  await nextCards.idle!();
  expect((await deckWords(deck1)).slice(5, 15).map((c) => c.word)).toEqual(Array.from({ length: 10 }, (_, i) => `word 1-${i + 6} easy hard`));
});

test('a card the learner has met is never swapped', async () => {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  await me('/v1/profile', 'PUT', profile);
  await me('/v1/plan', 'POST');
  const deck1 = (await json<Plan>(me('/v1/plan'))).decks[0]!.id;
  const sixth = (await deckWords(deck1))[5]!;
  await db.execute(sql`update cards set last_reviewed_at = now(), stage = 1 where id = ${sixth.id}`);
  await nextCards.adjust(sub, 'easier');
  await nextCards.idle!();
  const after = await deckWords(deck1);
  expect(after[5]!.word).toBe('word 1-6');
  expect(after.slice(6, 16).every((c) => c.word.endsWith(' easy'))).toBe(true);
});

// Found in the overnight content check (2026-12-08): the notice comes right after the learner swiped today's new words.
// Those swipes count: the next 10 are the words right after them, not 10 words further on.
test('after today\'s new words are swiped, the next 10 are the words right after them', async () => {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  await me('/v1/profile', 'PUT', profile);
  await me('/v1/plan', 'POST');
  const deck1 = (await json<Plan>(me('/v1/plan'))).decks[0]!.id;
  const round = await json<{ items: { kind: string; card: { id: string } }[] }>(me('/v1/review'));
  const today = round.items.filter((i) => i.kind === 'card').map((i) => i.card.id);
  expect(today).toHaveLength(5);
  for (const id of today) expect((await me(`/v1/cards/${id}/swipe`, 'POST', { direction: 'hard' })).status).toBe(200);
  await nextCards.adjust(sub, 'easier');
  await nextCards.idle!();
  expect((await deckWords(deck1)).map((c) => c.word)).toEqual([
    ...Array.from({ length: 5 }, (_, i) => `word 1-${i + 1}`),
    ...Array.from({ length: 10 }, (_, i) => `word 1-${i + 6} easy`),
    ...Array.from({ length: 5 }, (_, i) => `word 1-${i + 16}`),
  ]);
});
