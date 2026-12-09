import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { sql } from 'drizzle-orm';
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
import { fixtureKaiChat, type KaiChat, type KaiContext } from '../../src/llm/kai-chat.js';
import { fixtureOpenerWriter, type OpenerInput, type OpenerWriter } from '../../src/llm/kai-opener.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { inlineSpareJobs } from '../../src/review/spare.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// The Kai tab on the real database (docs/v2/round-5.md A, docs/v2/contract.md 13): the daily opener, the dot, turns
// with `tab: true`, a sentence that counts as a review, and the counting.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-kai-tab-`);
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

const kai = createKaiStore(db);
let written: OpenerInput[] = [];
let writer: OpenerWriter = fixtureOpenerWriter;
let seen: KaiContext[] = [];
let kaiChat: KaiChat = fixtureKaiChat;

beforeAll(async () => {
  const t = await makeTestKeys();
  // teach: false = the day's opener never teaches here; these tests check the kinds' turn. The teaching moments (build 12) have their own tests in kai-b12.test.ts.
  const kaiTab = createKaiTab({ store: createKaiTabStore(db), writer: { write: (i) => (written.push(i), writer.write(i)) }, script: scriptReader({}), cards, useItJudge: fixtureUseItJudge, teach: false });
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), spareJobs, widget: createWidgetStore(db), reviewNow: () => now, kai, kaiChat: { answer: (c) => (seen.push(c), kaiChat.answer(c)) }, kaiNow: () => now, randomWords: createRandomWordsStore(db), kaiTab, deckMaker: fixtureDeckMaker });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
beforeEach(() => {
  now = START;
  written = [];
  seen = [];
  writer = fixtureOpenerWriter;
  kaiChat = fixtureKaiChat;
});
afterAll(() => pool.end());

type Card = { id: string; deckId: string; word: string; stage: number };
type Item = { kind: 'card' | 'check'; card: Card; check?: { id: string; answer: number } };
type Round = { items: Item[] };
type Plan = { decks: { id: string }[] };
type Choice = { text: string; translation: string | null; action: string | null };
type Message = { id: string; from: 'kai' | 'user'; text: string; translation: string | null; word?: { word: string; already: boolean; added: boolean }; opener?: { id: string; kind: string }; sentence?: { cardId: string; word: string } };
type Opener = { opener: { id: string; kind: string; day: string; answered: boolean; word?: string; cardId?: string } | null; messages: Message[]; removed: string[] };
type Chat = { messages: Message[]; choices: Choice[] };
type Turn = { userMessage: Message | null; messages: Message[]; options: string[]; choices: Choice[]; action?: string | null; review?: { cardId: string; word: string; good: boolean; counted: boolean; stage: number } };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
const tick = () => (now = new Date(now.getTime() + 1000));

// A learner with a fresh plan who did their first round: 5 new words, all Got it, the 2 checks right.
async function learner(opts: { profile?: boolean } = {}) {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  if (opts.profile === false) return { sub, me, words: [] as Card[] };
  expect((await me('/v1/profile', 'PUT', { ...profile, wordsPerDay: 5 })).status).toBe(200);
  expect((await me('/v1/profile/chat', 'PUT', { name: 'Maya' })).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  expect((await json<Plan>(me('/v1/plan'))).decks.length).toBeGreaterThan(0);
  const first = await json<Round>(me('/v1/review'));
  for (const i of first.items) {
    tick();
    if (i.kind === 'check') expect((await me(`/v1/checks/${i.check!.id}/answer`, 'POST', { choice: i.check!.answer })).status).toBe(200);
    else expect((await me(`/v1/cards/${i.card.id}/swipe`, 'POST', { direction: 'got_it' })).status).toBe(200);
  }
  return { sub, me, words: first.items.filter((i) => i.kind === 'card').map((i) => i.card) };
}
const opener = (me: Call) => (tick(), json<Opener>(me('/v1/kai/opener', 'POST')));
const turn = (me: Call, body: object) => (tick(), json<Turn>(me('/v1/kai/chat/turns', 'POST', body)));
const events = async (sub: string) => (await db.execute(sql`select name, details from kai_events where user_id = ${sub} order by created_at, id`)).rows as { name: string; details: Record<string, unknown> }[];
const nextDay = (days = 1) => (now = new Date(now.getTime() + days * DAY));

test('one opener a day, made once with the fast model; an unanswered one is replaced the next day; an answered one stays', async () => {
  const l = await learner();
  expect(await json(l.me('/v1/kai/dot'))).toEqual({ dot: true, opener: 'new', notice: false });
  const a = await opener(l.me);
  expect(a.opener).toMatchObject({ kind: 'fun_fact', day: '2026-12-02', answered: false });
  expect(a.opener!.cardId).toBeDefined();
  expect(l.words.map((w) => w.word)).toContain(a.opener!.word);
  expect(a.removed).toEqual([]);
  expect(a.messages.length).toBeGreaterThanOrEqual(1);
  const last = a.messages.at(-1)!;
  expect(last).toMatchObject({ from: 'kai', opener: { id: a.opener!.id, kind: 'fun_fact' } });
  // The word is the learner's own: "In My words", no add button.
  expect(last.word).toMatchObject({ word: a.opener!.word, already: true });
  const chat = await json<Chat>(l.me('/v1/kai/chat'));
  expect(chat.messages.map((m) => m.id)).toEqual(a.messages.map((m) => m.id));
  expect(chat.choices.length).toBeGreaterThanOrEqual(2);
  expect(chat.choices.length).toBeLessThanOrEqual(3);
  expect(written).toHaveLength(1);
  // Again the same day: the same opener, no model call.
  const again = await opener(l.me);
  expect(again.opener!.id).toBe(a.opener!.id);
  expect(again.messages.map((m) => m.id)).toEqual(a.messages.map((m) => m.id));
  expect(written).toHaveLength(1);
  expect(await json(l.me('/v1/kai/dot'))).toEqual({ dot: true, opener: 'waiting', notice: false });

  // The next day: not answered, so it is replaced. Its lines leave the chat for good.
  nextDay();
  expect(await json(l.me('/v1/kai/dot'))).toEqual({ dot: true, opener: 'new', notice: false });
  const b = await opener(l.me);
  expect(b.opener).toMatchObject({ kind: 'quiz', day: '2026-12-03', answered: false });
  expect(b.removed.sort()).toEqual(a.messages.map((m) => m.id).sort());
  expect((await json<Chat>(l.me('/v1/kai/chat'))).messages.map((m) => m.id)).toEqual(b.messages.map((m) => m.id));
  // A quiz has 3 meaning buttons; the right one is the word's meaning.
  const quiz = await json<Chat>(l.me('/v1/kai/chat'));
  expect(quiz.choices).toHaveLength(3);
  const right = l.words.find((w) => w.word === b.opener!.word)!;
  const meaning = (await db.execute(sql`select translation from cards where id = ${right.id}`)).rows[0]!.translation as string;
  expect(quiz.choices.map((c) => c.text)).toContain(meaning);

  // Answer it with a tap: answered, and Kai is told what it asked.
  seen = [];
  const t = await turn(l.me, { text: meaning, tab: true });
  expect(t.userMessage!.text).toBe(meaning);
  expect(seen[0]!.tab).toMatchObject({ opener: { kind: 'quiz', word: b.opener!.word, answer: meaning } });
  expect((await opener(l.me)).opener).toMatchObject({ id: b.opener!.id, answered: true });
  expect(await json(l.me('/v1/kai/dot'))).toEqual({ dot: false, opener: null, notice: false });

  // The next day: the answered quiz stays in the history.
  nextDay();
  const c = await opener(l.me);
  expect(c.removed).toEqual([]);
  expect(c.opener!.kind).not.toBe('quiz');
  const ids = (await json<Chat>(l.me('/v1/kai/chat'))).messages.map((m) => m.id);
  for (const m of b.messages) expect(ids).toContain(m.id);
  expect(written).toHaveLength(3);

  // Counted: shown (once per opener) and answered.
  const names = (await events(l.sub)).map((e) => e.name);
  expect(names.filter((n) => n === 'opener_shown')).toHaveLength(3);
  expect((await events(l.sub)).find((e) => e.name === 'opener_answered')).toMatchObject({ details: { kind: 'quiz', how: 'tapped' } });
}, 90_000);

test('praise uses the server numbers; a line with other numbers is not used; the model failing gives a quiz the server makes', async () => {
  const l = await learner();
  // Kinds turn: fun fact, quiz, praise. Answer each so the next day has a new one.
  await opener(l.me);
  nextDay();
  await opener(l.me);
  nextDay();
  writer = { write: async (i) => ({ lines: [{ text: `You learned **${(i.praise?.learned ?? 0) + 1}** words!`, translation: 'x' }], choices: [{ text: 'Thanks!', translation: 'Gracias' }, { text: 'More', translation: 'Más' }] }) };
  const p = await opener(l.me);
  expect(p.opener!.kind).toBe('praise');
  expect(written.at(-1)!.praise).toMatchObject({ learned: 5 });
  // The model's number was wrong: the fixed line with the server's numbers.
  expect(p.messages.map((m) => m.text).join(' ')).toContain('**5**');
  expect(p.messages.map((m) => m.text).join(' ')).not.toContain('**6**');
  nextDay();
  // 2026-12-07 (Hamid: apply the Kai chat review, proposal 10): the fixed new-word opener is no longer the fallback.
  writer = { write: async () => Promise.reject(new Error('down')) };
  const f = await opener(l.me);
  expect(f.opener).toMatchObject({ kind: 'quiz' });
  expect(f.messages.at(-1)!.text).toBe(`Do you know **${f.opener!.word}**? Tap its meaning 🤔`);
  expect((await json<Chat>(l.me('/v1/kai/chat'))).choices).toHaveLength(3);
}, 90_000);

test('no profile: no opener, no dot; the events route takes tab_opened only', async () => {
  const l = await learner({ profile: false });
  expect(await opener(l.me)).toEqual({ opener: null, messages: [], removed: [] });
  expect(await json(l.me('/v1/kai/dot'))).toEqual({ dot: false, opener: null, notice: false });
  const k = await learner();
  expect((await k.me('/v1/kai/events', 'POST', { name: 'tab_opened' })).status).toBe(204);
  expect((await k.me('/v1/kai/events', 'POST', { name: 'opener_shown' })).status).toBe(400);
  expect((await events(k.sub)).map((e) => e.name)).toEqual(['tab_opened']);
}, 60_000);

test('a tab turn always ends with something to answer; without tab the turn is as before', async () => {
  const l = await learner();
  // The stand-in says "How interesting! Tell me more." with one option: not a question, fewer than 2 options.
  const plain = await turn(l.me, { text: 'I like music' });
  expect(plain.choices.map((c) => c.text)).toEqual(['Vamos a practicar']);
  const tab = await turn(l.me, { text: 'I like music', tab: true });
  expect(tab.choices.map((c) => c.text)).toEqual(['Vamos a practicar', 'Tell me more']);
  // A question at the end is enough.
  kaiChat = { answer: async () => ({ lines: [{ text: 'Do you play an **instrument**? 🎸', translation: '¿Tocas un instrumento?' }] }) };
  expect((await turn(l.me, { text: 'Yes', tab: true })).choices).toEqual([]);
  // No options and no question: two fixed ones.
  kaiChat = { answer: async () => ({ lines: [{ text: 'Nice! 🎵', translation: '¡Bien!' }] }) };
  expect((await turn(l.me, { text: 'Guitar', tab: true })).choices.map((c) => c.text)).toEqual(['Tell me more', 'Quiz me']);
}, 60_000);

test('"+ Add a word": Kai\'s question is saved before the answer; a word card on an owned word says already; adding a word is counted', async () => {
  const l = await learner();
  const t = await turn(l.me, { text: 'How do I say para llevar', tab: true, asked: 'add_word' });
  expect(t.userMessage!.text).toBe('How do I say para llevar');
  const chat = await json<Chat>(l.me('/v1/kai/chat'));
  const at = chat.messages.findIndex((m) => m.id === t.userMessage!.id);
  expect(chat.messages[at - 1]).toMatchObject({ from: 'kai', text: 'Which word do you want to add? ✏️' });
  expect(seen.at(-1)!.tab).toMatchObject({ asked: 'add_word' });
  // The stand-in's card: a new word, can be added.
  const card = t.messages.find((m) => m.word)!;
  expect(card.word).toMatchObject({ word: 'para llevar', already: false, added: false });
  expect((await l.me(`/v1/kai/chat/messages/${card.id}/add-word`, 'POST')).status).toBe(200);
  expect((await events(l.sub)).find((e) => e.name === 'word_added')).toMatchObject({ details: { fromOpener: false } });
  // A word the learner has: already from the start.
  const own = l.words[0]!.word;
  kaiChat = { answer: async () => ({ lines: [{ text: `**${own}** means this 🙂`, translation: 'x' }], word: { word: own, translation: 'x', example: `I **${own}**.`, exampleTranslation: 'x' }, options: ['OK', 'Quiz me'] }) };
  const mine = await turn(l.me, { text: `What does ${own} mean?`, tab: true });
  expect(mine.messages.at(-1)!.word).toMatchObject({ word: own, already: true, added: false });
  // "+ Make your own deck" saves its own question; "Generate" on the deck Kai offers is counted.
  kaiChat = { answer: async () => ({ lines: [{ text: 'A deck about **cooking**? 🍳', translation: 'x' }], decks: [{ topic: 'Cooking', title: 'Cooking', titleTranslation: 'Cocina', reason: 'You like it', wordCount: 10 }] }) };
  const deck = await turn(l.me, { text: 'Cooking', tab: true, asked: 'make_deck' });
  expect((await json<Chat>(l.me('/v1/kai/chat'))).messages.some((m) => m.text === 'What should your deck be about? 📚')).toBe(true);
  const deckId = (deck.messages.at(-1) as Message & { decks: { id: string }[] }).decks[0]!.id;
  expect((await l.me(`/v1/decks/${deckId}/generate`, 'POST')).status).toBe(200);
  expect((await events(l.sub)).filter((e) => e.name === 'deck_made')).toHaveLength(1);
  // A deck the learner made without Kai is not counted.
  const made = await l.me('/v1/decks', 'POST', { topic: 'Sports' });
  expect(made.status).toBe(201);
  const mineDeck = await json<{ id: string }>(made);
  expect((await l.me(`/v1/decks/${mineDeck.id}/generate`, 'POST')).status).toBe(200);
  expect((await events(l.sub)).filter((e) => e.name === 'deck_made')).toHaveLength(1);
}, 60_000);

test('a sentence Kai asks for is judged: a good one counts as a Got it once, only for a word due today; a tap is not judged', async () => {
  const l = await learner();
  const w = l.words[0]!;
  // Day 4: the words of day 1 (seeds, back the next day: item 107) are due.
  nextDay(3);
  kaiChat = { answer: async () => ({ lines: [{ text: `Want to try a sentence with **${w.word}**? ✍️`, translation: 'x' }], options: ['Not now', 'Show me an example'], sentence: w.word }) };
  const ask = await turn(l.me, { text: 'Hi', tab: true });
  expect(ask.messages.at(-1)!.sentence).toEqual({ cardId: w.id, word: w.word });
  // A tap on one of its options is not a sentence: Kai answers normally.
  kaiChat = fixtureKaiChat;
  const tap = await turn(l.me, { text: 'Not now', tab: true });
  expect(tap).not.toHaveProperty('review');
  // Ask again, then a bad sentence: nothing changes.
  kaiChat = { answer: async () => ({ lines: [{ text: `Try a sentence with **${w.word}**? ✍️`, translation: 'x' }], options: ['Not now'], sentence: w.word }) };
  await turn(l.me, { text: 'OK', tab: true });
  // A typed ask for an example is not judged; Kai keeps asking.
  kaiChat = { answer: async () => ({ lines: [{ text: `For example: I **${w.word}**. Now you? ✍️`, translation: 'x' }] }) };
  const example = await turn(l.me, { text: 'Show me another example', tab: true });
  expect(example).not.toHaveProperty('review');
  expect(example.messages.at(-1)!.sentence).toEqual({ cardId: w.id, word: w.word });
  const bad = await turn(l.me, { text: 'I like tea', tab: true });
  expect(bad.review).toEqual({ cardId: w.id, word: w.word, good: false, counted: false, stage: 0 });
  expect(bad.messages[0]!.text).toContain('can’t find');
  // Kai asks again (the line after a bad sentence keeps asking), and a good one counts.
  expect(bad.messages.at(-1)!.sentence).toEqual({ cardId: w.id, word: w.word });
  const good = await turn(l.me, { text: `I use ${w.word} every day`, tab: true });
  expect(good.review).toEqual({ cardId: w.id, word: w.word, good: true, counted: true, stage: 1 });
  expect(good.choices.length >= 2 || /[?？؟]\s*$/.test(good.messages.at(-1)!.text)).toBe(true);
  // Once a day: the word is not due any more; today's round has no card for it (a practice check of the fill may still ask it).
  expect((await json<Round>(l.me('/v1/review'))).items.filter((i) => i.kind === 'card').map((i) => i.card.id)).not.toContain(w.id);
  kaiChat = { answer: async () => ({ lines: [{ text: `Again with **${w.word}**? ✍️`, translation: 'x' }], options: ['Not now'], sentence: w.word }) };
  await turn(l.me, { text: 'More', tab: true });
  expect((await turn(l.me, { text: `${w.word} again`, tab: true })).review).toMatchObject({ good: true, counted: false, stage: 1 });
}, 90_000);

test('a word card on a word the learner does not have asks to add it; an owned word and a turn outside the tab keep Kai\'s line', async () => {
  const l = await learner();
  const card = (word: string) => ({ lines: [{ text: 'Sure 🙂', translation: 'Claro' }, { text: `Here is your card for **${word}** 🃏`, translation: `Aquí tienes tu tarjeta de ${word}` }], word: { word, translation: 'negociar', example: `We **${word}** a price.`, exampleTranslation: 'Negociamos un precio.' } });
  kaiChat = { answer: async () => card('negotiate') };
  const fresh = await turn(l.me, { text: 'What does negotiate mean?', tab: true });
  expect(fresh.messages.map((m) => m.text)).toEqual(['Sure 🙂', 'Want to add **negotiate** to your words?']);
  expect(fresh.messages.at(-1)).toMatchObject({ translation: 'Want to add negotiate to your words?', word: { word: 'negotiate', already: false } });
  // Already in their words: Kai's own line stays.
  const own = l.words[0]!.word;
  kaiChat = { answer: async () => card(own) };
  expect((await turn(l.me, { text: `What does ${own} mean?`, tab: true })).messages.at(-1)!.text).toBe(`Here is your card for **${own}** 🃏`);
  // Not in the tab (older app builds): as before.
  kaiChat = { answer: async () => card('bargain') };
  expect((await turn(l.me, { text: 'What does bargain mean?' })).messages.at(-1)!.text).toBe('Here is your card for **bargain** 🃏');
}, 60_000);

// Found on Android (2026-12-06): a new word typed after "+ Add a word" said "In My words" and could not be added,
// because a later deck of the plan (a skeleton, not started) already listed it. Only words in decks the learner can
// study now count as theirs. Such a word moves: it goes to Random words now and leaves the not-started plan deck
// (the deck is one word shorter, with no refill), so it is never learned twice.
test('a word only in a not-started plan deck is not "already": adding it moves it out of that deck', async () => {
  const l = await learner();
  const [later] = (
    await db.execute(sql`select c.id, c.word, c.deck_id as "deckId" from cards c join decks d on d.id = c.deck_id
      where d.user_id = ${l.sub} and d.plan_state = 'skeleton' and c.removed_at is null order by d.position, c.position limit 1`)
  ).rows as { id: string; word: string; deckId: string }[];
  expect(later).toBeDefined();
  const count = async () => ((await db.execute(sql`select count(*)::int as n from cards where deck_id = ${later!.deckId} and removed_at is null`)).rows[0] as { n: number }).n;
  const before = await count();
  kaiChat = { answer: async () => ({ lines: [{ text: `You say **${later!.word}** 🙂`, translation: 'x' }], word: { word: later!.word, translation: 'x', example: `I **${later!.word}**.`, exampleTranslation: 'x' } }) };
  const t = await turn(l.me, { text: later!.word, tab: true, asked: 'add_word' });
  const card = t.messages.find((m) => m.word)!;
  expect(card.word).toMatchObject({ word: later!.word, already: false, added: false });
  const added = await json<{ deckTitle: string; already: boolean }>(l.me(`/v1/kai/chat/messages/${card.id}/add-word`, 'POST'));
  expect(added).toMatchObject({ already: false, deckTitle: 'Random Words 1' });
  // The plan deck no longer has it; the learner has it once, in Random words.
  expect(await count()).toBe(before - 1);
  const copies = (await db.execute(sql`select d.kind from cards c join decks d on d.id = c.deck_id where d.user_id = ${l.sub} and lower(c.word) = lower(${later!.word}) and c.removed_at is null`)).rows as { kind: string }[];
  expect(copies).toEqual([{ kind: 'random' }]);
  // A word of a deck the learner studies now (today's round) is still "already".
  const own = l.words[0]!.word;
  kaiChat = { answer: async () => ({ lines: [{ text: `**${own}** 🙂`, translation: 'x' }], word: { word: own, translation: 'x', example: `I **${own}**.`, exampleTranslation: 'x' } }) };
  const mine = await turn(l.me, { text: own, tab: true, asked: 'add_word' });
  expect(mine.messages.at(-1)!.word).toMatchObject({ word: own, already: true });
}, 60_000);

// The Kai chat test of 2026-12-07 (docs/v2/kai-chat-review-2026-12-07.md): "hi again" after a sentence ask was judged
// as the sentence, and "Tell me more" and "Quiz me" were added where they did not fit.
test('after a sentence ask, a greeting or a "later" is not judged: Kai answers and keeps asking', async () => {
  const l = await learner();
  const w = l.words[0]!;
  kaiChat = { answer: async () => ({ lines: [{ text: `Write a sentence with **${w.word}** ✍️`, translation: 'x' }], sentence: w.word }) };
  const ask = await turn(l.me, { text: 'Hi', tab: true });
  // A sentence ask with no question and no options gets "Show me an example" and "Skip this word", not "Tell me more".
  expect(ask.choices.map((c) => c.text)).toEqual(['Show me an example', 'Skip this word']);
  kaiChat = { answer: async () => ({ lines: [{ text: 'Hi again! 👋 Ready for your sentence?', translation: 'x' }] }) };
  for (const text of ['hi again', 'cool, thanks', '👍']) {
    const t = await turn(l.me, { text, tab: true });
    expect(t).not.toHaveProperty('review');
    expect(t.messages.at(-1)!.sentence).toEqual({ cardId: w.id, word: w.word });
  }
  // A real try is still judged.
  expect((await turn(l.me, { text: `I use ${w.word} every day`, tab: true })).review).toMatchObject({ good: true });
}, 60_000);

test('when Kai takes the learner to Review, no buttons are added (the app leaves the chat)', async () => {
  const l = await learner();
  kaiChat = { answer: async () => ({ lines: [{ text: 'Great! Taking you to **Review** 🚀', translation: 'x' }], action: 'review' }) };
  const t = await turn(l.me, { text: 'Let us practice now', tab: true });
  expect(t.action).toBe('review');
  expect(t.choices).toEqual([]);
}, 60_000);

// The Kai chat test of 2026-12-07, proposals 2, 4, 8, 9 (docs/v2/kai-chat-review-2026-12-07.md).
test('a sentence ask ends with the day: the next day a 3-word hello is not judged', async () => {
  const l = await learner();
  const w = l.words[0]!;
  kaiChat = { answer: async () => ({ lines: [{ text: `Write a sentence with **${w.word}** ✍️`, translation: 'x' }], sentence: w.word }) };
  await turn(l.me, { text: 'Hi', tab: true });
  nextDay();
  kaiChat = { answer: async () => ({ lines: [{ text: 'Hi again! 👋 How was your day?', translation: 'x' }] }) };
  const t = await turn(l.me, { text: 'hi again Kai', tab: true });
  expect(t).not.toHaveProperty('review');
  expect(t.messages.at(-1)!.sentence).toBeUndefined();
}, 60_000);

test('a word card ends with "Use it in a sentence" and "Quiz me" (a new word\'s card asks to add it instead)', async () => {
  const l = await learner();
  const own = l.words[0]!.word;
  kaiChat = { answer: async () => ({ lines: [{ text: `That is **${own}** 🙂`, translation: 'x' }], word: { word: own, translation: 'x', example: `I **${own}**.`, exampleTranslation: 'x' } }) };
  const t = await turn(l.me, { text: `what does ${own} mean`, tab: true });
  expect(t.choices.map((c) => c.text)).toEqual(['Use it in a sentence', 'Quiz me']);
}, 60_000);

test('praise with Persian digits is kept; a quiz answered with 👍 tells Kai no meaning was tapped', async () => {
  const l = await learner();
  await opener(l.me);
  nextDay();
  const q = await opener(l.me);
  expect(q.opener!.kind).toBe('quiz');
  seen = [];
  await turn(l.me, { text: '👍', tab: true });
  expect(seen[0]!.tab).toMatchObject({ opener: { kind: 'quiz', tapped: false } });
  nextDay();
  writer = { write: async (i) => ({ lines: [{ text: `آفرین! **${String(i.praise!.learned).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!)}** کلمه 🎉`, translation: 'x' }], choices: [{ text: 'مرسی', translation: 'Gracias' }, { text: 'بیشتر', translation: 'Más' }] }) };
  const p = await opener(l.me);
  expect(p.opener!.kind).toBe('praise');
  expect(p.messages.at(-1)!.text).toContain('آفرین');
}, 90_000);

// The Kai chat review, proposals 3, 5, 10, 11 (Hamid: apply all of them, 2026-12-07).
test('"Quiz me" is a quiz in the chat, answered by the server; "Practice in Review" goes to Review', async () => {
  const l = await learner();
  seen = [];
  const q = await turn(l.me, { text: 'Quiz me', tab: true });
  expect(seen).toHaveLength(0); // no model call
  expect(q.action).toBeNull();
  expect(q.messages.at(-1)!.text).toMatch(/^Do you know \*\*.+\*\*\? Tap its meaning 🤔$/);
  expect(q.choices).toHaveLength(3);
  const word = q.messages.at(-1)!.text.match(/\*\*(.+)\*\*/)![1]!;
  const meaning = (await db.execute(sql`select c.translation from cards c join decks d on d.id = c.deck_id where d.user_id = ${l.sub} and c.word = ${word} limit 1`)).rows[0]!.translation as string;
  const wrong = q.choices.find((c) => c.text !== meaning)!.text;
  const no = await turn(l.me, { text: wrong, tab: true });
  expect(no.messages.at(-1)!.text).toBe(`Not quite 🙂 **${word}** = ${meaning}`);
  expect(no.choices.map((c) => c.text)).toEqual(['Another quiz', 'Practice in Review']);
  const again = await turn(l.me, { text: 'Another quiz', tab: true });
  expect(again.choices).toHaveLength(3);
  const word2 = again.messages.at(-1)!.text.match(/\*\*(.+)\*\*/)![1]!;
  const meaning2 = (await db.execute(sql`select c.translation from cards c join decks d on d.id = c.deck_id where d.user_id = ${l.sub} and c.word = ${word2} limit 1`)).rows[0]!.translation as string;
  expect((await turn(l.me, { text: meaning2, tab: true })).messages.at(-1)!.text).toBe(`Right! ✅ **${word2}** = ${meaning2}`);
  const go = await turn(l.me, { text: 'Practice in Review', tab: true });
  expect(go.action).toBe('review');
  expect(go.choices).toEqual([]);
  expect(seen).toHaveLength(0);
}, 60_000);

test('the opener knows the learner: job, last talk, the name every other day; new kinds take turns', async () => {
  const l = await learner();
  await db.execute(sql`update profiles set occupation = 'nurse' where user_id = ${l.sub}`);
  kaiChat = { answer: async () => ({ lines: [{ text: 'Long shift today? 😴', translation: 'x' }] }) };
  await turn(l.me, { text: 'I am so tired after work', tab: true });
  nextDay();
  writer = fixtureOpenerWriter;
  const kinds: string[] = [];
  for (let i = 0; i < 10; i++) {
    const o = await opener(l.me);
    kinds.push(o.opener!.kind);
    const input = written.at(-1);
    if (input) {
      expect(input.about).toMatchObject({ job: 'nurse', goal: 'travel' });
      if (i === 0) expect(input.about!.lastTalk!.map((m) => m.text)).toContain('I am so tired after work');
    }
    await turn(l.me, { text: 'ok', tab: true }); // answered, so the next day has a new one
    nextDay();
  }
  for (const k of ['fun_fact', 'quiz', 'praise', 'about_day', 'which_right', 'culture', 'sentence', 'fill_gap']) expect(kinds).toContain(k);
  // The name is given on about half the days, not every day.
  const named = written.filter((w) => w.name).length;
  expect(named).toBeGreaterThan(0);
  expect(named).toBeLessThan(written.length);
}, 120_000);

test('a "Which is right?" or gap opener with a wrong shape falls back; a new-word opener offers a word for the job', async () => {
  const l = await learner();
  await db.execute(sql`update profiles set occupation = 'nurse' where user_id = ${l.sub}`);
  // Day 1 fun_fact … day 5 which_right: the model writes no sentences, so the server quiz comes.
  for (let i = 0; i < 4; i++) {
    await opener(l.me);
    await turn(l.me, { text: 'ok', tab: true });
    nextDay();
  }
  writer = { write: async (i) => (i.kind === 'which_right' ? { lines: [{ text: 'Which is right? 🤔', translation: 'x' }] } : fixtureOpenerWriter.write(i)) };
  const w = await opener(l.me);
  expect(written.at(-1)!.kind).toBe('which_right');
  expect(w.opener!.kind).toBe('quiz');
  // The new-word opener (no model) with a job has "A word for my job".
  await db.execute(sql`delete from kai_openers where user_id = ${l.sub}`);
  writer = { write: async () => Promise.reject(new Error('down')) };
  await db.execute(sql`update cards set stage = 0, planted_at = null where deck_id in (select id from decks where user_id = ${l.sub})`); // every word is new again
  const n = await opener(l.me);
  expect(n.opener!.kind).toBe('new_word');
  expect((await json<Chat>(l.me('/v1/kai/chat'))).choices.map((c) => c.text)).toEqual(['Yes, one word', 'A word for my job', 'Not today']);
}, 120_000);
