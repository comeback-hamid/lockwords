import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createDecksStore } from '../../src/db/decks.js';
import { createPicturesStore } from '../../src/db/pictures.js';
import { createKaiStore } from '../../src/db/kai.js';
import { createLearnerPlanStore } from '../../src/db/plan.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { createWidgetStore } from '../../src/db/widget.js';
import { inlineWordPictureJobs } from '../../src/decks/word-pictures.js';
import { loadEnv } from '../../src/env.js';
import { createRandomWordsStore } from '../../src/decks/random-words.js';
import { createKaiTab } from '../../src/kai/tab.js';
import { createKaiTabStore } from '../../src/kai/tab-store.js';
import { scriptReader } from '../../src/kai/script.js';
import { fixtureSheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureDeckMaker, fixtureUseItJudge } from '../../src/llm/fixture.js';
import { buildKaiPrompt, fixtureKaiChat, type KaiChat, type KaiContext } from '../../src/llm/kai-chat.js';
import { fixtureOpenerWriter } from '../../src/llm/kai-opener.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { inlineSpareJobs } from '../../src/review/spare.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';


// One language per bubble on the real database (Hamid, 2026-12-14, the "three" chat of TestFlight build 25: a Persian
// speaker learning English). Kai's lines and options as the real model wrote them, through the whole turn.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-kai-one-language-`);
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(makeTemplate('en-a2-b1', 6, 20)));

const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const cards = createCardsStore(db);
const sheetMaker = fixtureSheetMaker();
const deps: PlanDeps = { plan, pictures, sheetMaker, templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker };
const wordPictures = inlineWordPictureJobs({ pictures, sheetMaker });
const inlineSpares = inlineSpareJobs({ plan, cards, contentMaker: fixtureContentMaker, checkMaker: fixtureQuickCheckMaker, wordPictures });
const spareJobs = { ...inlineSpares, idle: async () => (await inlineSpares.idle!(), wordPictures.idle!()) };

const START = new Date('2026-12-14T10:00:00Z');
let now = START;
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;
let seen: KaiContext[] = [];
let kaiChat: KaiChat = fixtureKaiChat;

beforeAll(async () => {
  const t = await makeTestKeys();
  const kaiTab = createKaiTab({ store: createKaiTabStore(db), writer: fixtureOpenerWriter, script: scriptReader({}), cards, useItJudge: fixtureUseItJudge, teach: false });
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), spareJobs, widget: createWidgetStore(db), reviewNow: () => now, kai: createKaiStore(db), kaiChat: { answer: (c) => (seen.push(c), kaiChat.answer(c)) }, kaiNow: () => now, randomWords: createRandomWordsStore(db), kaiTab, deckMaker: fixtureDeckMaker, useItJudge: fixtureUseItJudge });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
beforeEach(() => {
  now = START;
  seen = [];
  kaiChat = fixtureKaiChat;
});
afterAll(() => pool.end());

type Card = { id: string; word: string };
type Item = { kind: 'card' | 'check'; card: Card; check?: { id: string; answer: number } };
type Choice = { text: string; translation: string | null; action: string | null };
type Message = { id: string; from: 'kai' | 'user'; text: string; translation: string | null; sentence?: { cardId: string; word: string } };
type Chat = { messages: Message[]; choices: Choice[] };
type Turn = { userMessage: Message | null; messages: Message[]; options: string[]; choices: Choice[]; review?: unknown };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const tick = () => (now = new Date(now.getTime() + 1000));
const PERSIAN = /\p{Script=Arabic}/u;

// A Persian speaker learning English, after their first round.
async function learner() {
  const me = await signIn(crypto.randomUUID());
  expect((await me('/v1/profile', 'PUT', { learningLanguage: 'en', nativeLanguage: 'fa', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [], wordsPerDay: 5 })).status).toBe(200);
  expect((await me('/v1/profile/chat', 'PUT', { name: 'Hamid' })).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  await me('/v1/plan');
  const first = await json<{ items: Item[] }>(me('/v1/review'));
  for (const i of first.items) {
    tick();
    if (i.kind === 'check') await me(`/v1/checks/${i.check!.id}/answer`, 'POST', { choice: i.check!.answer });
    else await me(`/v1/cards/${i.card.id}/swipe`, 'POST', { direction: 'got_it' });
  }
  return { me, words: first.items.filter((i) => i.kind === 'card').map((i) => i.card) };
}
const turn = (me: Call, body: object) => (tick(), json<Turn>(me('/v1/kai/chat/turns', 'POST', body)));
const answers = (...list: unknown[]) => {
  let i = 0;
  kaiChat = { answer: async () => list[Math.min(i++, list.length - 1)] };
};

test('the "three" chat: Kai’s bubbles and options are in the learned language; the sentence to say has no translated label; a Persian sentence is not taken as the sentence', async () => {
  const l = await learner();
  const card = l.words[0]!;
  const w = card.word;
  const own1 = `حمید، این جمله یعنی «من سه چمدان دارم». حالا تو یه جمله با ${w} بنویس. مثلاً چند تا چمدان داری؟`;
  // What the real model answered (TestFlight build 25): a line in English, a line in Persian, and the example sentence
  // as a tap option with its Persian translation.
  answers({
    lines: [{ text: `I have **${w}** bags. 💼`, translation: `من ${w} چمدان دارم.` }, { text: own1, translation: own1 }],
    options: [`I have ${w} bags.`, 'Skip this word'], optionTranslations: ['من سه چمدان دارم.', 'از این کلمه بگذر'], sentence: w,
  });
  const a = await turn(l.me, { text: `با «${w}» یه جمله بساز`, tab: true, cardId: card.id });
  // Bug B: no Kai line of this turn is written in Persian.
  expect(a.messages.map((m) => m.text)).toEqual([`I have **${w}** bags. 💼`]);
  // Bug A: the sentence to say shows in English whatever the switch says; the command follows the switch.
  expect(a.choices).toEqual([{ text: `I have ${w} bags.`, translation: null, action: null }, { text: 'Skip this word', translation: 'از این کلمه بگذر', action: null }]);
  expect(a.messages.at(-1)!.sentence).toMatchObject({ cardId: card.id, word: w });
  // Kai's own line about the word, saved before the learner's: English, with its Persian for the switch.
  const chat = await json<Chat>(l.me('/v1/kai/chat'));
  const about = chat.messages[chat.messages.findIndex((m) => m.id === a.userMessage!.id) - 1]!;
  expect(about.text).toBe(`Let’s look at **${w}**. What do you want to do with it?`);
  expect(about.translation).toMatch(PERSIAN);
  expect(about.translation).toContain(w);

  // The learner sends the sentence in Persian. Kai is told it is not the sentence it asked for; nothing is judged.
  const own2 = `جمله‌ات به فارسی درست بود. حالا همین را با ${w} به انگلیسی بنویس. مثلاً: I have ${w} …`;
  const nice = { text: `Nice try, Hamid! 😊 Say it in English: **I have ${w} bags.**`, translation: `آفرین حمید! به انگلیسی بگو: I have ${w} bags.` };
  answers({ lines: [nice, { text: own2, translation: own2 }], options: ['من سه چمدان دارم.'], sentence: w });
  const b = await turn(l.me, { text: 'من سه چمدان دارم.', tab: true });
  expect(b.review).toBeUndefined();
  expect(seen.at(-1)!.tab!.sentenceAsk).toEqual({ word: w });
  expect(buildKaiPrompt(seen.at(-1)!).user).toContain(`You asked the learner to write one sentence with "${w}"`);
  expect(b.messages.map((m) => m.text)).toEqual([nice.text]);
  // The Persian sentence is never offered as an option: the two fixed ones of a sentence ask fill up.
  expect(b.choices.map((c) => c.text)).toEqual(['Show me an example', 'Skip this word']);
  expect(b.choices.every((c) => !PERSIAN.test(c.text))).toBe(true);
  expect(b.messages.at(-1)!.sentence).toMatchObject({ cardId: card.id });
}, 60_000);

test('an answer with every line in Persian is asked for once more', async () => {
  const l = await learner();
  const own = { text: 'سلام حمید! امروز چطوری؟', translation: 'سلام حمید! امروز چطوری؟' };
  answers({ lines: [own] }, { lines: [{ text: 'Hi Hamid! 🙂 How are you **today**?', translation: 'سلام حمید! امروز چطوری؟' }] });
  const t = await turn(l.me, { text: 'سلام', tab: true });
  expect(seen).toHaveLength(2);
  expect(t.messages.map((m) => m.text)).toEqual(['Hi Hamid! 🙂 How are you **today**?']);
}, 60_000);

test('a tap on an option shown in Persian (translation on) is that option: "Quiz me" is the server’s quiz, not a model call', async () => {
  const l = await learner();
  const fa = await scriptReader({})('fa');
  answers({ lines: [{ text: 'Good job today! 🎉', translation: 'امروز عالی بودی!' }], options: ['Tell me more', 'Quiz me'], optionTranslations: [fa.tabMore, fa.tabQuiz] });
  const a = await turn(l.me, { text: 'Hello', tab: true });
  expect(a.choices.map((c) => c.translation)).toEqual([fa.tabMore, fa.tabQuiz]);
  seen = [];
  // The app with the switch on sends the label it showed.
  const q = await turn(l.me, { text: fa.tabQuiz!, tab: true });
  expect(seen).toHaveLength(0);
  expect(q.userMessage!.text).toBe(fa.tabQuiz);
  expect(q.messages.at(-1)!.text).toMatch(/^Do you know \*\*/);
  expect(q.choices).toHaveLength(3);
}, 60_000);
