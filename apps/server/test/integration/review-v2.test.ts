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
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { createWidgetStore } from '../../src/db/widget.js';
import { inlineWordPictureJobs } from '../../src/decks/word-pictures.js';
import { loadEnv } from '../../src/env.js';
import { fixtureSheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { inlineSpareJobs } from '../../src/review/spare.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// V2 review rules on the real database, on a learner's plan (docs/v2/contract.md 5). The clock is set by the test.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-review-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));

const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const cards = createCardsStore(db);
const sheetMaker = fixtureSheetMaker();
const deps: PlanDeps = { plan, pictures, sheetMaker, templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };
const wordPictures = inlineWordPictureJobs({ pictures, sheetMaker });
const inlineSpares = inlineSpareJobs({ plan, cards, contentMaker: fixtureContentMaker, checkMaker: fixtureQuickCheckMaker, wordPictures });
// The spare's card, then its picture.
const spareJobs = { ...inlineSpares, idle: async () => (await inlineSpares.idle!(), wordPictures.idle!()) };

const DAY = 86_400_000;
const START = new Date('2026-12-02T10:00:00Z');
let now = START;
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), spareJobs, widget: createWidgetStore(db), reviewNow: () => now });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
beforeEach(() => {
  now = START;
});
afterAll(() => pool.end());

type Card = { id: string; deckId: string; word: string; stage: number };
type Check = { id: string; cardId: string; type: 'gap' | 'meaning'; prompt: string; word?: string; options: string[]; answer: number; optionsIn: string };
type Item = { kind: 'card' | 'check'; card: Card; check?: Check };
type Round = { items: Item[]; canLearnMore: boolean; cards: Card[] };
type Plan = { learnedWords: number; decks: { id: string; title: string; state: string; wordCount: number }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
const shape = (r: Round) => r.items.map((i) => (i.kind === 'check' ? `?${i.card.word}:${i.check!.type}` : i.card.word));
const words = (deck: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `word ${deck}-${from + i}`);
const tick = () => (now = new Date(now.getTime() + 1000));

// A learner with a fresh plan: 6 decks of 20 words, the first three ready.
async function learner(wordsPerDay: number) {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', { ...profile, wordsPerDay })).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const decks = (await json<Plan>(me('/v1/plan'))).decks;
  const round = () => json<Round>(me('/v1/review'));
  const swipe = (id: string, direction: string) => (tick(), me(`/v1/cards/${id}/swipe`, 'POST', { direction }));
  const answer = (id: string, choice: number | null) => (tick(), me(`/v1/checks/${id}/answer`, 'POST', { choice }));
  const deckCards = async (at: number) => (await json<{ cards: Card[] }>(me(`/v1/decks/${decks[at]!.id}`))).cards;
  const row = async (id: string) => (await db.execute(sql`select stage, known, hard, misses, removed_at is not null as removed from cards where id = ${id}`)).rows[0];
  const events = async () => (await db.execute(sql`select kind from review_events where user_id = ${sub} and undone_at is null order by created_at`)).rows.map((r) => r.kind);
  return { sub, me, decks, round, swipe, answer, deckCards, row, events };
}

test('new words per day: the first round has today\'s words of the first deck and 2 checks; a day\'s number is the limit; "5 more" adds five; a new day brings the next ones', async () => {
  const l = await learner(5);
  expect(await json(l.me('/v1/review/home'))).toEqual({ newCount: 5, dueCount: 0, canContinue: true, fromDeckTitle: 'Deck 1', widgetCardOpen: true }); // canContinue: round 2
  const first = await l.round();
  expect(shape(first)).toEqual(['word 1-1', 'word 1-2', 'word 1-3', '?word 1-2:meaning', 'word 1-4', 'word 1-5', '?word 1-4:gap']);
  expect(first.canLearnMore).toBe(true);
  expect(first.cards.map((c) => c.word)).toEqual(words(1, 1, 5)); // the V1 field, until stream D is merged
  const [c1, c2, c3, k1, c4, c5, k2] = first.items as [Item, Item, Item, Item, Item, Item, Item];
  expect(k1.check).toEqual({ id: expect.any(String), cardId: c2.card.id, type: 'meaning', prompt: 'word 1-2', word: 'word 1-2', options: expect.any(Array), answer: expect.any(Number), optionsIn: 'native' });
  expect(k1.check!.options).toHaveLength(3);
  expect(k1.check!.options[k1.check!.answer]).toBe('≈ word 1-2');
  expect(k2.check).toMatchObject({ type: 'gap', prompt: 'I often say ______ at work.', optionsIn: 'target' });
  expect(k2.check).not.toHaveProperty('word'); // a gap check never shows the word
  expect(k2.check!.options).toHaveLength(3); // Hamid, 2026-12-14: fill the gap has 3 options (it had 2)

  // Item 107 (2026-12-09): a new word is planted as a seed (stage 0), back tomorrow. No jump to stage 2.
  expect(await json(l.swipe(c1.card.id, 'easy'))).toMatchObject({ stage: 0, planted: true, backInDays: 1 }); // the V1 name
  expect(await json(l.swipe(c2.card.id, 'got_it'))).toMatchObject({ stage: 0, planted: true, known: false, hard: false, backInDays: 1 });
  await l.swipe(c3.card.id, 'got_it');
  // The first round's checks come right after their card: the word already moved today, so an answer changes no level.
  expect(await json(l.answer(k1.check!.id, k1.check!.answer))).toEqual({ correct: true, stage: 0 });
  expect(await json(l.swipe(c4.card.id, 'hard'))).toMatchObject({ stage: 0, planted: true, hard: true, backInDays: 1 });
  await l.swipe(c5.card.id, 'got_it');
  expect(await json(l.answer(k2.check!.id, null))).toEqual({ stage: 0 }); // skipped: no `correct`
  expect(await l.events()).toEqual(['got_it', 'got_it', 'got_it', 'hard', 'got_it']);
  expect((await json<Plan>(l.me('/v1/plan'))).learnedWords).toBe(5);

  // Today's five are done: no more new words today, and a sixth one cannot be swiped.
  const sixth = (await l.deckCards(0))[5]!;
  const refused = await l.swipe(sixth.id, 'got_it');
  expect(refused.status).toBe(409);
  expect(await refused.json()).toEqual({ error: 'not_due' });
  expect(await l.round()).toMatchObject({ items: [], canLearnMore: true });
  expect(await json(l.me('/v1/review/home'))).toMatchObject({ newCount: 0, dueCount: 0 });

  expect((await l.me('/v1/review/more', 'POST', { count: 3 })).status).toBe(400);
  const more = await l.me('/v1/review/more', 'POST', { count: 5 });
  expect(more.status).toBe(200);
  expect(shape((await more.json()) as Round)).toEqual(words(1, 6, 10)); // cards only: the 2 checks belong to the first round
  expect((await l.swipe(sixth.id, 'got_it')).status).toBe(200);

  // The next day (item 107): the six seeds of yesterday are due (1 in every 3 as a check), then five new words. The
  // seeds are review cards: they take none of today's five new words. 11 items, so nothing is filled (the fill has its
  // own test in review-round3).
  now = new Date(START.getTime() + DAY);
  expect(shape(await l.round())).toEqual(['word 1-1', 'word 1-2', '?word 1-3:meaning', 'word 1-4', 'word 1-5', '?word 1-6:meaning', 'word 1-7', 'word 1-8', 'word 1-9', 'word 1-10', 'word 1-11']);
  expect(await json(l.me('/v1/review/home'))).toEqual({ newCount: 5, dueCount: 6, canContinue: true, fromDeckTitle: 'Deck 1', widgetCardOpen: true });
});

test('when a deck has no new words left the next deck starts by itself, and the decks after it are prepared', async () => {
  const l = await learner(10);
  await db.execute(sql`update cards set stage = 1, last_reviewed_at = now(), due_at = now() + interval '20 days' where deck_id = ${l.decks[0]!.id} and position >= 3`);
  const round = await l.round();
  expect(round.cards.map((c) => c.word)).toEqual([...words(1, 1, 3), ...words(2, 1, 7)]);
  // Every word of the first deck is met: reading the round starts the preparation of the deck that is now third.
  await db.execute(sql`update cards set stage = 1, last_reviewed_at = now(), due_at = now() + interval '20 days' where deck_id = ${l.decks[0]!.id}`);
  expect((await l.round()).cards.map((c) => c.word)).toEqual(words(2, 1, 10));
  expect(await json(l.me('/v1/review/home'))).toMatchObject({ newCount: 10, fromDeckTitle: 'Deck 2' });
  // The round does not wait for the preparation: wait for it here, reading the database (GET /v1/plan would itself
  // start a preparation). A fixed 400 ms was too short on a busy Mac.
  const statesNow = async () => (await db.execute(sql`select plan_state from decks where user_id = ${l.sub} and removed_at is null order by position`)).rows.map((r) => r.plan_state);
  const want = ['ready', 'ready', 'ready', 'ready', 'skeleton', 'skeleton'];
  for (const end = Date.now() + 15_000; Date.now() < end && JSON.stringify(await statesNow()) !== JSON.stringify(want); ) await new Promise((r) => setTimeout(r, 50));
  expect((await json<Plan>(l.me('/v1/plan'))).decks.map((d) => d.state)).toEqual(want);
}, 30_000);

test('Too easy: the word leaves the deck and a spare takes its place, prepared in the background; undo gives the spare back; no spare, no replacement', async () => {
  const l = await learner(5);
  const [w1, w2] = await l.deckCards(0);
  const spares = async () => ((await db.execute(sql`select spares from decks where id = ${l.decks[0]!.id}`)).rows[0]!.spares as { text: string }[]).map((s) => s.text);
  const swiped = await l.swipe(w1!.id, 'too_easy');
  expect(swiped.status).toBe(200);
  const result = (await swiped.json()) as { known: boolean; hard: boolean; replacement?: { id: string; deckId: string; word: string } };
  expect(result).toMatchObject({ known: true, hard: false, replacement: { id: expect.any(String), deckId: l.decks[0]!.id, word: 'spare 1-1' } });
  expect(await l.events()).toEqual(['too_easy']);
  expect(await spares()).toEqual(['spare 1-2', 'spare 1-3', 'spare 1-4', 'spare 1-5']);
  await spareJobs.idle!();
  const spare = (await db.execute(sql`select position, translation, example, stage, kind, replaces_card_id, picture_id is not null as picture, (select count(*)::int from quick_checks q where q.card_id = cards.id) as checks from cards where id = ${result.replacement!.id}`)).rows[0];
  expect(spare).toEqual({ position: 20, translation: '≈ spare 1-1', example: 'I use spare 1-1 every day.', stage: 0, kind: 'word', replaces_card_id: w1!.id, picture: true, checks: 2 });
  // Not learned, not counted; the deck keeps its size; the spare is the deck's last new word.
  const p = await json<Plan>(l.me('/v1/plan'));
  expect(p).toMatchObject({ learnedWords: 0 });
  expect(p.decks[0]!.wordCount).toBe(20);
  expect((await l.deckCards(0)).at(-1)).toMatchObject({ word: 'spare 1-1', cardReady: true });
  // Too easy does not use up one of today's new words.
  expect((await l.round()).cards.map((c) => c.word)).toEqual(words(1, 2, 6));

  const undone = await l.me('/v1/review/undo', 'POST');
  expect(undone.status).toBe(200);
  expect(await undone.json()).toMatchObject({ card: { id: w1!.id, stage: 0 } });
  expect(await l.row(w1!.id)).toMatchObject({ known: false });
  expect(await l.row(result.replacement!.id)).toMatchObject({ removed: true });
  expect(await spares()).toEqual(['spare 1-1', 'spare 1-2', 'spare 1-3', 'spare 1-4', 'spare 1-5']);
  expect((await l.round()).cards.map((c) => c.word)).toEqual(words(1, 1, 5));

  // The V1 name does the same. With no spare left, nothing replaces the word.
  expect(await json(l.swipe(w1!.id, 'known'))).toMatchObject({ known: true, replacement: { word: 'spare 1-1' } });
  await db.execute(sql`update decks set spares = '[]'::jsonb where id = ${l.decks[0]!.id}`);
  const bare = (await json(l.swipe(w2!.id, 'too_easy'))) as Record<string, unknown>;
  expect(bare).toMatchObject({ known: true });
  expect(bare).not.toHaveProperty('replacement');
  expect(await l.events()).toEqual(['too_easy', 'too_easy']);
  await spareJobs.idle!();
});

test('quick checks in a round: 1 in every 3 items for words marked Got it; right = up one stage, wrong = Hard, skipped = a normal card; undo takes an answer back', async () => {
  const l = await learner(15);
  const first = await l.round();
  for (const c of first.cards.slice(0, 12)) expect((await l.swipe(c.id, 'got_it')).status).toBe(200);
  now = new Date(START.getTime() + DAY); // item 107: the seeds come back the next day
  const round = await l.round();
  expect(round.items).toHaveLength(12 + 15);
  expect(round.items.map((i) => i.kind).join()).toBe([...Array(4).fill(['card', 'card', 'check']).flat(), ...Array(15).fill('card')].join()); // 1 in every 3 since round 2 (it was 5)
  const [a, b] = round.items.filter((i) => i.kind === 'check') as [Item, Item];
  expect(a).toMatchObject({ card: { word: 'word 1-3', stage: 0, planted: true }, check: { type: 'meaning', cardId: a.card.id } }); // a seed: pick the meaning
  expect(round.cards).toHaveLength(27);

  // Right: up one stage.
  expect(await json(l.answer(a.check!.id, a.check!.answer))).toEqual({ correct: true, stage: 1 });
  expect(await l.row(a.card.id)).toMatchObject({ stage: 1, hard: false });
  // Wrong: the same as Hard (item 107: the word stays at its stage, comes back tomorrow, and is hard).
  const wrong = (b.check!.answer + 1) % 3;
  expect(await json(l.answer(b.check!.id, wrong))).toEqual({ correct: false, stage: 0 });
  expect(await l.row(b.card.id)).toMatchObject({ stage: 0, hard: true, misses: 1 });
  expect((await l.events()).slice(-2)).toEqual(['check_right', 'check_wrong']);
  // A second answer changes nothing.
  expect(await json(l.answer(b.check!.id, b.check!.answer))).toEqual({ correct: true, stage: 0 });
  expect(await l.events()).toHaveLength(14);

  // Undo takes the answer back and hands the check over again.
  const undone = await l.me('/v1/review/undo', 'POST');
  expect(undone.status).toBe(200);
  expect(await undone.json()).toMatchObject({ card: { id: b.card.id, stage: 0, planted: true }, check: { id: b.check!.id, type: 'meaning' } });
  expect(await l.row(b.card.id)).toMatchObject({ stage: 0, hard: false, misses: 0 });
  // Skipped: nothing changes, and the word comes back as a normal card.
  expect(await json(l.answer(b.check!.id, null))).toEqual({ stage: 0 });
  expect(await l.row(b.card.id)).toMatchObject({ stage: 0, hard: false });
  const again = await l.round();
  expect(again.items.find((i) => i.card.id === b.card.id)).toMatchObject({ kind: 'card' });
  expect(again.items.some((i) => i.card.id === a.card.id)).toBe(false); // answered: done for today
  expect((await l.swipe(b.card.id, 'got_it')).status).toBe(200);

  expect((await l.answer(a.check!.id, 7)).status).toBe(400);
  expect((await l.answer(crypto.randomUUID(), 0)).status).toBe(404);
  const stranger = await signIn(crypto.randomUUID());
  expect((await stranger(`/v1/checks/${a.check!.id}/answer`, 'POST', { choice: 0 })).status).toBe(404);

  expect((await json<{ today: Record<string, number> }>(l.me('/v1/review/summary'))).today).toMatchObject({ words: 2, gotIt: 2, hard: 0, tooEasy: 0 });
});

test('Review home: the widget card stays closed once it was closed', async () => {
  const l = await learner(10);
  expect((await json<{ widgetCardOpen: boolean }>(l.me('/v1/review/home'))).widgetCardOpen).toBe(true);
  expect((await l.me('/v1/widget-card/close', 'POST')).status).toBe(204);
  expect(await json(l.me('/v1/review/home'))).toEqual({ newCount: 10, dueCount: 0, canContinue: true, fromDeckTitle: 'Deck 1', widgetCardOpen: false });
});

test('the summary counts Got it, Hard and Too easy; the lock screen list still has the hard words only', async () => {
  const l = await learner(10);
  const [a, b, c] = (await l.round()).cards;
  await l.swipe(a!.id, 'got_it');
  await l.swipe(b!.id, 'hard');
  await l.swipe(c!.id, 'too_easy');
  expect((await json<{ today: Record<string, unknown> }>(l.me('/v1/review/summary'))).today).toEqual({ words: 3, minutes: 1, gotIt: 1, hard: 1, tooEasy: 1, easy: 1, known: 1, stages: [0, 0, 0], planted: 2, watered: 0, grew: 0 }); // item 107: new words become seeds
  expect(await json(l.me('/v1/hard-words'))).toEqual({ words: [{ word: 'word 1-2', translation: '≈ word 1-2' }] });
  expect((await json<{ slots: { word: string }[] }>(l.me('/v1/widget/plan'))).slots.every((s) => s.word === 'word 1-2')).toBe(true);
  expect(await json(l.me('/v1/review/rules'))).toEqual({ gotItBackInDays: [1, 7, 30, 30, 90, 90], easyBackInDays: [1, 7, 30, 30, 90, 90], plantedGotItBackInDays: [3, 7, 30, 30, 90, 90] });
  await spareJobs.idle!();
});
