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

// Round 2 of V2 on the real database (docs/v2/round-2.md 6): "Continue", next rounds and practice on the same day.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-continue-`);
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
type Round = { items: Item[]; canLearnMore: boolean; canContinue: boolean; newWordsDone?: boolean; wordsMaking?: boolean; cards: Card[] };
type Plan = { learnedWords: number; decks: { id: string; title: string; state: string; wordCount: number }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
const shape = (r: Round) => r.items.map((i) => (i.kind === 'check' ? `${i.practice ? 'p' : ''}?${i.card.word}:${i.check!.type}` : `${i.practice ? 'p:' : ''}${i.card.word}`)); // p: = a word card shown again (round 5)
// The item with this name in a round (build 12: the practice is mixed in, so no fixed places).
const find = (r: Round, name: string) => r.items[shape(r).indexOf(name)]!;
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

test('Continue (round 5): the words of the round before come back first (Hard first), then 5 new words; asking again gives the same round', async () => {
  const l = await learner(5);
  const first = await l.round();
  expect(first.canContinue).toBe(true);
  expect(first.canLearnMore).toBe(true); // stays for the app builds that are out
  // Before the first round is done, "next" is today's round as it is.
  expect(shape(await next(l))).toEqual(shape(first));
  await firstRoundDone(l);
  expect(await json(l.me('/v1/review/home'))).toEqual({ newCount: 0, dueCount: 0, canContinue: true, widgetCardOpen: true });

  const second = await next(l);
  // Round 5 (part D): w4 was Hard: its card first, its check at least 3 items later. w2 had "meaning" and w4 had "gap"
  // in the first round: they get the other type. Build 12 (102): the practice is mixed in between the word cards,
  // never two practice items next to each other.
  expect(shape(second)).toEqual(['p:word 1-4', 'p?word 1-1:meaning', 'word 1-6', 'p?word 1-2:gap', 'word 1-7', 'p?word 1-3:meaning', 'word 1-8', 'p?word 1-5:meaning', 'word 1-9', 'p?word 1-4:meaning', 'word 1-10']);
  expect(second).toMatchObject({ canContinue: true, canLearnMore: false });
  expect(second.items.filter((i) => i.kind === 'check').every((i) => i.practice === true)).toBe(true);
  expect(second.items.filter((i) => i.kind === 'card' && 'practice' in i).map((i) => i.card.word)).toEqual(['word 1-4']);
  expect(second.cards.map((c) => c.word)).toEqual(['word 1-4', 'word 1-1', 'word 1-6', 'word 1-2', 'word 1-7', 'word 1-3', 'word 1-8', 'word 1-5', 'word 1-9', 'word 1-10']);
  expect(shape(await next(l))).toEqual(shape(second)); // the same round, and no 5 more words on top
  // Review home keeps saying "Continue" in the middle of a next round, and today's own round stays done.
  expect(await json(l.me('/v1/review/home'))).toMatchObject({ newCount: 0, dueCount: 0, canContinue: true });
  expect((await l.round()).items).toEqual([]);

  const [p1, p2, n6, p4] = [find(second, 'p?word 1-1:meaning'), find(second, 'p?word 1-2:gap'), find(second, 'word 1-6'), find(second, 'p?word 1-4:meaning')];
  // Wrong = Hard: the same stage (item 107; here a seed), back tomorrow, on the lock screen.
  await l.swipe(n6.card.id, 'got_it');
  expect(await json(l.answer(p1.check!.id, wrongOf(p1.check!)))).toEqual({ correct: false, stage: 0 });
  expect(await l.row(p1.card.id)).toMatchObject({ stage: 0, hard: true, misses: 1 });
  expect((await l.events()).slice(-1)).toEqual(['check_wrong']);
  // Right: nothing changes (a word moves once a day), and no history row.
  const before = (await l.events()).length;
  expect(await json(l.answer(p4.check!.id, p4.check!.answer))).toEqual({ correct: true, stage: 0 });
  expect(await l.row(p4.card.id)).toMatchObject({ stage: 0, hard: true, misses: 1 });
  expect(await json(l.answer(p4.check!.id, wrongOf(p4.check!)))).toEqual({ correct: false, stage: 0 }); // a second send changes nothing
  expect(await l.events()).toHaveLength(before);
  // Skipped: nothing changes, and the word does not come back as a card.
  expect(await json(l.answer(p2.check!.id, null))).toEqual({ stage: 0 });
  expect((await l.round()).items).toEqual([]);
  // Round 3 (part G): w6 was swiped Got it in this round, so its practice check waits in it.
  expect(shape(await next(l))).toEqual(['p:word 1-4', 'word 1-7', 'p?word 1-3:meaning', 'word 1-8', 'p?word 1-5:meaning', 'word 1-9', 'word 1-10', 'p?word 1-6:meaning']);
}, 60_000);

// Item 107: a first miss keeps the stage, so what Undo gives back is the miss and the hard mark.
test('Undo takes a practice answer back: the check comes again, and a wrong answer gives the word its state back', async () => {
  const l = await learner(5);
  await firstRoundDone(l);
  const second = await next(l);
  const [p1, p4] = [find(second, 'p?word 1-1:meaning'), find(second, 'p?word 1-4:meaning')]; // round 5: w4's card is first, its check comes later
  expect(await json(l.answer(p4.check!.id, p4.check!.answer))).toEqual({ correct: true, stage: 0 });
  expect(await json(l.answer(p1.check!.id, wrongOf(p1.check!)))).toEqual({ correct: false, stage: 0 });
  expect(await l.row(p1.card.id)).toMatchObject({ stage: 0, hard: true, misses: 1 });
  const undone = await l.me('/v1/review/undo', 'POST');
  expect(undone.status).toBe(200);
  expect(await undone.json()).toMatchObject({ card: { id: p1.card.id, stage: 0, planted: true }, check: { id: p1.check!.id, type: 'meaning' } });
  expect(await l.row(p1.card.id)).toMatchObject({ stage: 0, hard: false, misses: 0 });
  expect(shape(await next(l))).toEqual(shape(second).filter((w) => w !== 'p?word 1-4:meaning')); // w1's practice is back in its place; w4's check stays done
  // A right answer (no history row) is taken back too.
  expect(await json(l.answer(p1.check!.id, p1.check!.answer))).toEqual({ correct: true, stage: 0 });
  const again = await l.me('/v1/review/undo', 'POST');
  expect(await again.json()).toMatchObject({ card: { id: p1.card.id }, check: { id: p1.check!.id } });
  expect(shape(await next(l))).toEqual(shape(second).filter((w) => w !== 'p?word 1-4:meaning'));
}, 60_000);

test('round after round: each check type once a day per word, a skipped word is left out, a spare word waits at the end of its deck, each Continue adds 5 new words', async () => {
  const l = await learner(5);
  await firstRoundDone(l);
  const second = await next(l);
  for (const i of second.items) {
    if (i.kind === 'check') await l.answer(i.check!.id, i.card.word === 'word 1-5' ? null : i.check!.answer); // w5: skipped
    else {
      const res = await l.swipe(i.card.id, i.card.word === 'word 1-6' ? 'too_easy' : 'got_it'); // w6: Too easy, a spare word takes its place
      expect(res.status).toBe(200);
    }
  }
  await spareJobs.idle!();
  expect(await json(l.me('/v1/review/home'))).toMatchObject({ newCount: 0, dueCount: 0, canContinue: true });
  // Round 3 (part G): the words swiped Got it in round 2 get their practice inside round 2, at its end.
  // (Round 5: w4's card came first in round 2; Got it on it changed nothing.)
  const rest = await next(l);
  expect(shape(rest)).toEqual(['p?word 1-7:meaning', 'p?word 1-8:meaning', 'p?word 1-9:meaning', 'p?word 1-10:meaning']);
  for (const i of rest.items) await l.answer(i.check!.id, i.check!.answer);
  const third = await next(l);
  // Round 5: the new words of round 2 come back first. They had their meaning check inside round 2 (round 3, part G),
  // so now they get the gap check. Then 5 new words in plan order, then one fill check to make 10: w1 (w2 and w4
  // had both checks today, w5 was skipped, w6 left its deck). Build 12 (102): mixed in between the word cards.
  // Hamid, 2026-12-14: the spare word that took w6's place is not first any more. It waits at the end of its deck,
  // after the deck's other new words (it was: 'spare 1-1' first, then words 1-11 to 1-14).
  expect(shape(third)).toEqual(['word 1-11', 'p?word 1-7:gap', 'word 1-12', 'p?word 1-8:gap', 'word 1-13', 'p?word 1-9:gap', 'word 1-14', 'p?word 1-10:gap', 'word 1-15', 'p?word 1-1:gap']);
  expect((await l.deckCards(0)).map((c) => c.word).slice(-2)).toEqual(['word 1-20', 'spare 1-1']);
  for (const i of third.items.filter((x) => x.kind === 'card')) expect((await l.swipe(i.card.id, 'got_it')).status).toBe(200);
  // A new word beyond the round is still refused.
  const beyond = (await l.deckCards(0)).find((c) => c.word === 'word 1-16')!;
  expect((await l.swipe(beyond.id, 'got_it')).status).toBe(409);
  // The old button still works for the app builds that are out.
  const more = await l.me('/v1/review/more', 'POST', { count: 5 });
  expect(more.status).toBe(200);
  expect((await l.swipe(beyond.id, 'got_it')).status).toBe(200);
}, 60_000);

// Item 107 follow-up (2026-12-09) replaced the end: it was "no practice left either: Continue has nothing".
test('no new word is ready: the round is practice only; no practice left either: an extra round brings today\'s words again', async () => {
  const l = await learner(5);
  await firstRoundDone(l);
  // The next words are not there (stands for: the next deck is still being prepared).
  await db.execute(sql`update cards set removed_at = now() where planted_at is null and stage = 0 and deck_id in (select id from decks where user_id = ${l.sub})`); // the unseen words (item 107: a planted seed has stage 0 too)
  const second = await next(l);
  // Round 5: w4 (Hard) as its card, and its check last. Build 12 (102): the only word card sits between two practice items.
  expect(shape(second)).toEqual(['p?word 1-1:meaning', 'p:word 1-4', 'p?word 1-2:gap', 'p?word 1-3:meaning', 'p?word 1-5:meaning', 'p?word 1-4:meaning']);
  expect(second.canContinue).toBe(true);
  for (const i of second.items) await (i.kind === 'check' ? l.answer(i.check!.id, i.check!.answer) : l.swipe(i.card.id, 'got_it'));
  const third = await next(l);
  // Item 128 (2026-12-09, "every round has at least 10 cards"): it was a round of these 3 practice items alone. Now
  // the round is filled with what there is: the two other words of today come again as word cards.
  expect(shape(third)).toEqual(['p?word 1-1:gap', 'p:word 1-2', 'p?word 1-3:gap', 'p:word 1-4', 'p?word 1-5:gap']);
  expect(third.canContinue).toBe(true); // after these every word had both checks today, but an extra round always has words
  for (const i of third.items) await (i.kind === 'check' ? l.answer(i.check!.id, i.check!.answer) : l.swipe(i.card.id, 'got_it'));
  expect(await json(l.me('/v1/review/home'))).toMatchObject({ newCount: 0, dueCount: 0, canContinue: true });
  // No practice type left, no new word, and every planted word was met today: today's words come again as word cards
  // (early reviews). It was an empty round.
  const extra = await next(l);
  expect(shape(extra).sort()).toEqual(['p:word 1-1', 'p:word 1-2', 'p:word 1-3', 'p:word 1-4', 'p:word 1-5']);
  expect(extra).toMatchObject({ canContinue: true, canLearnMore: false });
  // A new day: the words are due again, and practice starts fresh.
  now = new Date(START.getTime() + 3 * DAY);
  const day4 = await l.round();
  expect(day4.items.length).toBe(5);
  expect(day4.canContinue).toBe(true);
}, 60_000);

// ---- Round 4 (docs/v2/round-4.md A1): a daily cap on new words, then practice only ----
test('the daily cap: 20 new words a day (first round included), then the next rounds are practice only, Hard first', async () => {
  const l = await learner(5);
  const first = await l.round();
  expect(first).toMatchObject({ newWordsDone: false, wordsMaking: false });
  // Do every round: swipe new words Got it (the 2nd word of each round Hard), answer every check right.
  const play = async (r: Round) => {
    let n = 0;
    for (const i of r.items) {
      if (i.kind === 'check') expect((await l.answer(i.check!.id, i.check!.answer)).status).toBe(200);
      else expect((await l.swipe(i.card.id, n++ === 1 ? 'hard' : 'got_it')).status).toBe(200);
    }
  };
  await play(first);
  const newOf = (r: Round) => r.items.filter((i) => i.kind === 'card' && !i.practice).length; // round 5: not a word card shown again
  let started = newOf(first);
  let last = first;
  for (let k = 0; k < 12 && started < 20; k++) {
    last = await next(l);
    started += newOf(last);
    expect(last.newWordsDone).toBe(started >= 20);
    await play(last);
  }
  expect(started).toBe(20); // never more than the cap
  expect(last.newWordsDone).toBe(true);
  expect(last.canContinue).toBe(true); // practice goes on
  // After the cap: practice only, Hard first.
  const practice = await next(l);
  expect(practice.items.length).toBeGreaterThan(0);
  expect(practice.items.every((i) => i.practice)).toBe(true); // round 5: a word card shown again is practice too
  expect(practice.newWordsDone).toBe(true);
  const hard = (await db.execute(sql`select id from cards where hard and deck_id in (select id from decks where user_id = ${l.sub})`)).rows.map((r) => r.id as string);
  const firstSoft = practice.items.findIndex((i) => !hard.includes(i.card.id));
  expect(practice.items.slice(firstSoft).some((i) => hard.includes(i.card.id))).toBe(false);
  // A new word is still refused beyond the rounds.
  const beyond = (await l.deckCards(1)).find((c) => c.stage === 0)!;
  expect((await l.swipe(beyond.id, 'got_it')).status).toBe(409);
}, 120_000);

test('the cap is 2 x words a day when that is more than 20', async () => {
  const l = await learner(15);
  const first = await l.round();
  expect(first.items.filter((i) => i.kind === 'card').length).toBe(15);
  expect(first.newWordsDone).toBe(false); // 30 a day
  for (const i of first.items) if (i.kind === 'check') await l.answer(i.check!.id, i.check!.answer); else await l.swipe(i.card.id, 'got_it');
  let started = 15;
  for (let k = 0; k < 10 && started < 30; k++) {
    const r = await next(l);
    started += r.items.filter((i) => i.kind === 'card').length;
    expect(r.newWordsDone).toBe(started >= 30);
    for (const i of r.items) if (i.kind === 'check') await l.answer(i.check!.id, i.check!.answer); else await l.swipe(i.card.id, 'got_it');
  }
  expect(started).toBe(30);
}, 120_000);

test('nothing ready: wordsMaking says the next deck is being made; a learner with no plan deck left gets wordsMaking false', async () => {
  const l = await learner(5);
  await firstRoundDone(l);
  await db.execute(sql`update cards set removed_at = now() where planted_at is null and stage = 0 and deck_id in (select id from decks where user_id = ${l.sub} and status = 'ready')`);
  const second = await next(l);
  expect(second).toMatchObject({ newWordsDone: false, wordsMaking: true }); // decks 4 to 6 are not made yet
  await db.execute(sql`update decks set removed_at = now() where user_id = ${l.sub} and status <> 'ready'`);
  expect(await next(l)).toMatchObject({ wordsMaking: false });
}, 60_000);
