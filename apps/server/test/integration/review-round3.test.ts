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

// Round 3 of V2 on the real database (docs/v2/round-3.md C and G): never a round of 1 or 2, and a practice check
// later in the same round for every word swiped Got it.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-round3-`);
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
type Item = { kind: 'card' | 'check'; card: Card; check?: Check; practice?: boolean };
type Round = { items: Item[]; canLearnMore: boolean; canContinue: boolean; cards: Card[] };
type Swiped = { stage: number; practiceLater?: Item };
type Plan = { learnedWords: number; decks: { id: string; title: string; state: string; wordCount: number }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
const shape = (r: Round) => r.items.map((i) => (i.kind === 'check' ? `${i.practice ? 'p' : ''}?${i.card.word}:${i.check!.type}` : `${i.practice ? 'p:' : ''}${i.card.word}`)); // p: = a word card shown again (round 5)
// The item with this name in a round (build 12: the practice is mixed in, so no fixed places).
const find = (r: Round, name: string) => r.items[shape(r).indexOf(name)]!;
// Build 12 (102): no two practice items next to each other.
const apart = (r: Round) => r.items.every((i, at) => at === 0 || i.kind !== 'check' || r.items[at - 1]!.kind !== 'check');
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

const next = (l: { me: Call }) => json<Round>(l.me('/v1/review/next', 'POST'));
const wrongOf = (check: Check) => (check.answer + 1) % check.options.length;
// The first round of a learner with 5 words a day: w1 to w3 Got it, w2's check right, w4 Hard, w5 Got it, w4's check skipped.
async function firstRoundDone(l: Awaited<ReturnType<typeof learner>>) {
  const first = await l.round();
  const [c1, c2, c3, k1, c4, c5, k2] = first.items as [Item, Item, Item, Item, Item, Item, Item];
  for (const c of [c1, c2, c3]) await l.swipe(c.card.id, 'got_it');
  await l.answer(k1.check!.id, k1.check!.answer);
  await l.swipe(c4.card.id, 'hard');
  await l.swipe(c5.card.id, 'got_it');
  await l.answer(k2.check!.id, null);
  return first;
}

const undo = (l: { me: Call }) => (tick(), l.me('/v1/review/undo', 'POST'));
// Item 107: a seed comes back the next day. The fill is for words met before that are NOT due today, so these words
// get a later day (it stands for: watered already, waiting for their next stage).
async function notDueYet(l: { sub: string }, numbers: number[]) {
  const names = numbers.map((n) => `'word 1-${n}'`).join(',');
  await db.execute(sql`update cards set due_at = ${new Date(START.getTime() + 5 * DAY)} where word in ${sql.raw(`(${names})`)} and deck_id in (select id from decks where user_id = ${l.sub})`);
}
// Words of the first deck that the learner met before (stage 1, due in 5 days), each seen an hour after the one before.
// (Stage 1 since the item 107 follow-up: pick the meaning is the type of a seed and of stage 1 for this learner; it was stage 2.)
async function seenBefore(l: { sub: string }, from: number, to: number) {
  const names = Array.from({ length: to - from + 1 }, (_, i) => `word 1-${from + i}`);
  await db.execute(sql`update cards set stage = 1, due_at = ${new Date(START.getTime() + 5 * DAY)}, last_reviewed_at = ${new Date('2026-11-01T00:00:00Z')}::timestamptz + (position * interval '1 hour') where word in ${sql.raw(`(${names.map((n) => `'${n}'`).join(',')})`)} and deck_id in (select id from decks where user_id = ${l.sub})`);
}

test('part G: a word swiped Got it gets one practice check later in the same round; not Hard, not Too easy, not in the very first round', async () => {
  const l = await learner(5);
  const first = await l.round();
  expect(first.items).toHaveLength(7); // day 1: today's 5 new words and the 2 checks. Nothing seen before: no fill.
  expect(await json<Swiped>(l.swipe(first.items[0]!.card.id, 'got_it'))).not.toHaveProperty('practiceLater'); // the very first round keeps its 2 checks
  await undo(l);
  await firstRoundDone(l);
  const second = await next(l);
  // Round 5 (part D): the words of the round before (w4 Hard: its card first, its check at least 3 items later) and the
  // new words. Build 12 (102): the practice is mixed in between the word cards.
  expect(shape(second)).toEqual(['p:word 1-4', 'p?word 1-1:meaning', 'word 1-6', 'p?word 1-2:gap', 'word 1-7', 'p?word 1-3:meaning', 'word 1-8', 'p?word 1-5:meaning', 'word 1-9', 'p?word 1-4:meaning', 'word 1-10']);
  const n6 = find(second, 'word 1-6'), n7 = find(second, 'word 1-7');

  const got = await json<Swiped>(l.swipe(n6.card.id, 'got_it'));
  expect(got.practiceLater).toMatchObject({ kind: 'check', practice: true, card: { id: n6.card.id, word: 'word 1-6', stage: 0, planted: true }, check: { cardId: n6.card.id, type: 'meaning', word: 'word 1-6' } });
  // Asked again (an app build that does not know practiceLater, or the app opened again): it waits in the round,
  // mixed in like the other practice (build 12, 102; it was "at the end").
  const waits = await next(l);
  expect([...shape(waits)].sort()).toEqual([...shape(second).filter((w) => w !== 'word 1-6'), 'p?word 1-6:meaning'].sort());
  expect(apart(waits)).toBe(true);
  expect((await l.round()).items).toEqual([]); // today's own round stays done: the check belongs to the next round
  // Undo the Got it: its practice check is gone too.
  expect(await json(undo(l))).toMatchObject({ card: { id: n6.card.id, stage: 0 } });
  expect(shape(await next(l))).toEqual(shape(second));
  // V3 batch 0 (Hamid, 2026-12-08; it was "Hard gets none"): a Hard word gets a practice check in this round too.
  const hard = await json<Swiped>(l.swipe(n7.card.id, 'hard'));
  expect(hard.practiceLater).toMatchObject({ kind: 'check', practice: true, card: { id: n7.card.id, word: 'word 1-7' }, check: { cardId: n7.card.id, type: 'meaning' } });
  expect(shape(await next(l))).toContain('p?word 1-7:meaning');
  // Undo the Hard: its practice check is gone too.
  expect(await json(undo(l))).toMatchObject({ card: { id: n7.card.id, stage: 0 } });
  expect(shape(await next(l)).includes('p?word 1-7:meaning')).toBe(false);

  // Got it again: the same check. Wrong = Hard (item 107: the same stage, on the lock screen); a second send changes nothing.
  const again = await json<Swiped>(l.swipe(n6.card.id, 'got_it'));
  expect(again.practiceLater!.check!.id).toBe(got.practiceLater!.check!.id);
  const check = again.practiceLater!.check!;
  expect(await json(l.answer(check.id, wrongOf(check)))).toEqual({ correct: false, stage: 0 });
  expect(await l.row(n6.card.id)).toMatchObject({ stage: 0, hard: true, misses: 1 });
  expect(await json(l.answer(check.id, check.answer))).toEqual({ correct: true, stage: 0 }); // a second send: nothing changes
  expect(shape(await next(l)).includes('p?word 1-6:meaning')).toBe(false);
  // Undo the wrong answer: the word is as before (not hard, no miss) and the check waits again.
  expect(await json(undo(l))).toMatchObject({ card: { id: n6.card.id, stage: 0 }, check: { id: check.id } });
  expect(await l.row(n6.card.id)).toMatchObject({ stage: 0, hard: false, misses: 0 });
  expect(shape(await next(l))).toContain('p?word 1-6:meaning');
  // Right: nothing changes, and it is done.
  expect(await json(l.answer(check.id, check.answer))).toEqual({ correct: true, stage: 0 });
  expect(shape(await next(l)).includes('p?word 1-6:meaning')).toBe(false);
  // Too easy: none.
  expect(await json<Swiped>(l.swipe(find(second, 'word 1-8').card.id, 'too_easy'))).not.toHaveProperty('practiceLater');
}, 60_000);

test('part G: a practice check that waits is done before the next Continue round, which then practices the other type', async () => {
  const l = await learner(5);
  await firstRoundDone(l);
  const second = await next(l);
  for (const i of second.items) {
    if (i.kind === 'check') await l.answer(i.check!.id, i.check!.answer);
    else if (i.practice) expect((await l.swipe(i.card.id, 'got_it')).status).toBe(200); // round 5: w4's card shown again; it changes nothing
    else expect((await json<Swiped>(l.swipe(i.card.id, 'got_it'))).practiceLater).toBeDefined();
  }
  // The round is not done: the 5 Got it words wait for their practice.
  const rest = await next(l);
  expect(shape(rest)).toEqual(['p?word 1-6:meaning', 'p?word 1-7:meaning', 'p?word 1-8:meaning', 'p?word 1-9:meaning', 'p?word 1-10:meaning']);
  expect(await json(l.me('/v1/review/home'))).toMatchObject({ newCount: 0, dueCount: 0, canContinue: true });
  for (const i of rest.items) await l.answer(i.check!.id, i.check!.answer);
  const third = await next(l);
  // Round 5 (part D): the words swiped in round 2 (w6–w10) come back with the type they did not have today. w1, w3,
  // w5 ended right in round 2 and w4's card was Got it: they do not come back. Then the 5 new words: 10 items, no fill.
  // Build 12 (102): mixed in between the new words.
  expect(shape(third)).toEqual(['word 1-11', 'p?word 1-6:gap', 'word 1-12', 'p?word 1-7:gap', 'word 1-13', 'p?word 1-8:gap', 'word 1-14', 'p?word 1-9:gap', 'word 1-15', 'p?word 1-10:gap']);
}, 60_000);

test('part C: a round that starts with fewer than 10 items is filled with practice of words seen before, Hard first, once', async () => {
  const l = await learner(5);
  await firstRoundDone(l);
  const w2 = (await l.deckCards(0)).find((c) => c.word === 'word 1-2')!;
  await db.execute(sql`update cards set hard = true where id = ${w2.id}`); // a hard word that is not due today
  await notDueYet(l, [1, 2, 3, 5]);
  now = new Date(START.getTime() + DAY);
  // Day 2: the Hard word w4 is due, then 5 new words = 6 items. 4 practice checks fill it to 10: w2 (hard) first,
  // then the lowest stage, then the word seen longest ago. Build 12 (102): mixed in between the word cards.
  const day2 = await l.round();
  expect(shape(day2)).toEqual(['word 1-4', 'p?word 1-2:meaning', 'word 1-6', 'p?word 1-1:meaning', 'word 1-7', 'word 1-8', 'p?word 1-3:meaning', 'word 1-9', 'p?word 1-5:meaning', 'word 1-10']);
  expect(day2.cards.map((c) => c.word)).toEqual(['word 1-4', 'word 1-6', 'word 1-7', 'word 1-8', 'word 1-9', 'word 1-10']); // the V1 field: no practice
  expect(await json(l.me('/v1/review/home'))).toMatchObject({ newCount: 5, dueCount: 1, canContinue: true });
  // A right answer changes nothing; the round is not filled again as it gets shorter.
  const p2 = find(day2, 'p?word 1-2:meaning');
  expect(await json(l.answer(p2.check!.id, p2.check!.answer))).toEqual({ correct: true, stage: 0 });
  // A Got it word of this round waits in it too, before the fill (today's words first), mixed in (build 12, 102).
  const w4 = await json<Swiped>(l.swipe(day2.items[0]!.card.id, 'got_it'));
  expect(w4.practiceLater).toMatchObject({ card: { word: 'word 1-4' }, practice: true });
  expect(shape(await l.round())).toEqual(['word 1-6', 'p?word 1-4:meaning', 'word 1-7', 'p?word 1-1:meaning', 'word 1-8', 'p?word 1-3:meaning', 'word 1-9', 'p?word 1-5:meaning', 'word 1-10']);
  // A wrong fill answer is a Hard; Undo gives the word its state back and the check waits again.
  const p1 = find(day2, 'p?word 1-1:meaning');
  expect(await json(l.answer(p1.check!.id, wrongOf(p1.check!)))).toEqual({ correct: false, stage: 0 });
  expect(await l.row(p1.card.id)).toMatchObject({ stage: 0, hard: true, misses: 1 });
  expect(await json(undo(l))).toMatchObject({ card: { id: p1.card.id, stage: 0 }, check: { id: p1.check!.id } });
  expect(await l.row(p1.card.id)).toMatchObject({ stage: 0, hard: false, misses: 0 });
  expect(shape(await l.round())).toContain('p?word 1-1:meaning');
  // "Review this deck" is not filled.
  expect((await json<Round>(l.me(`/v1/review?deckId=${l.decks[0]!.id}`))).items.every((i) => !i.practice)).toBe(true);
}, 60_000);

test('part C: a Continue round with fewer than 10 items is filled with practice of words seen before; with nothing to practice it stays short', async () => {
  const l = await learner(5);
  await firstRoundDone(l);
  await seenBefore(l, 11, 16);
  // No new word is ready.
  await db.execute(sql`update cards set removed_at = now() where planted_at is null and stage = 0 and deck_id in (select id from decks where user_id = ${l.sub})`);
  const second = await next(l);
  // Round 5 (part D): the words of the round before (w4 Hard: its card, then its check), then 4 words seen before,
  // the one seen longest ago first, to make 10. Build 12 (102): the only word card sits between two practice items.
  expect(shape(second)).toEqual(['p?word 1-1:meaning', 'p:word 1-4', 'p?word 1-2:gap', 'p?word 1-3:meaning', 'p?word 1-5:meaning', 'p?word 1-4:meaning', 'p?word 1-11:meaning', 'p?word 1-12:meaning', 'p?word 1-13:meaning', 'p?word 1-14:meaning']);
  expect(shape(await next(l))).toEqual(shape(second)); // asked again: the same round
}, 60_000);
