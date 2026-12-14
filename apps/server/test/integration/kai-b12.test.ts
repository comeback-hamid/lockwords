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
import { buildKaiPrompt, fixtureKaiChat, type KaiChat, type KaiContext } from '../../src/llm/kai-chat.js';
import { fixtureOpenerWriter, type OpenerInput, type OpenerWriter } from '../../src/llm/kai-opener.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { inlineSpareJobs } from '../../src/review/spare.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Build 12 on the real database (docs/product.md 7.7, docs/v2/contract.md 13f to 13h): several words in one line with
// "Add all" (93), the teaching moments (94), and Kai as one chat with a memory (95).
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-kai-b12-`);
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
  const kaiTab = createKaiTab({ store: createKaiTabStore(db), writer: { write: (i) => (written.push(i), writer.write(i)) }, script: scriptReader({}), cards, useItJudge: fixtureUseItJudge });
  const onboardingKai = { next: async (i: { turns: { from: string }[] }) => (i.turns.filter((x) => x.from === 'user').length >= 2 ? { lines: [{ text: 'Thanks! I know enough now.', translation: 'Gracias.' }], done: true, answers: { occupation: 'nurse' } } : { lines: [{ text: `Question ${i.turns.length}?`, translation: 'Pregunta' }], done: false, answers: {} }) };
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), spareJobs, widget: createWidgetStore(db), reviewNow: () => now, kai, kaiChat: { answer: (c) => (seen.push(c), kaiChat.answer(c)) }, kaiNow: () => now, randomWords: createRandomWordsStore(db), kaiTab, deckMaker: fixtureDeckMaker, useItJudge: fixtureUseItJudge, onboardingKai, onboardingNow: () => now });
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
type Word = { word: string; translation: string; already: boolean; added: boolean; addToLabel?: string };
type Message = { id: string; from: 'kai' | 'user'; text: string; translation: string | null; word?: Word; words?: Word[]; source?: string; card?: { cardId: string; word: string; translation: string; stage: number }; opener?: { id: string; kind: string }; sentence?: { cardId: string; word: string } };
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

// ---- 93: several words in one line ----
test('several words named at once come as one table; "Add all" adds every word once, and a word the learner has is "already"', async () => {
  const l = await learner();
  const t = await turn(l.me, { text: 'Add these: manzana, pan, queso', tab: true, manyWords: true });
  const last = t.messages.at(-1)!;
  expect(last.word).toBeUndefined();
  expect(last.words!.map((w) => w.word)).toEqual(['manzana', 'pan', 'queso']);
  expect(last.words!.every((w) => !w.added && !w.already && w.translation)).toBe(true);
  // Kai's line over the table asks to add them all, so no filler buttons come with it.
  expect(last.text).toBe('Here are your **3** words. Shall I add them all?');
  expect(t.choices).toEqual([]);
  expect(seen.at(-1)!.tab).toMatchObject({ manyWords: true });
  expect(buildKaiPrompt(seen.at(-1)!).system).toContain('"words"');

  const added = await l.me(`/v1/kai/chat/messages/${last.id}/add-words`, 'POST');
  expect(added.status).toBe(200);
  const body = await json<{ words: { word: string; deckId: string; deckTitle: string; count: number; already: boolean }[] }>(added);
  expect(body.words.map((w) => [w.word, w.already])).toEqual([['manzana', false], ['pan', false], ['queso', false]]);
  expect(new Set(body.words.map((w) => w.deckId)).size).toBe(1);
  expect(body.words.map((w) => w.count)).toEqual([1, 2, 3]);
  expect((await events(l.sub)).filter((e) => e.name === 'word_added')).toHaveLength(3);
  // The chat reads them back as added; a second "Add all" changes nothing.
  const chat = await json<Chat>(l.me('/v1/kai/chat'));
  expect(chat.messages.find((m) => m.id === last.id)!.words!.every((w) => w.added)).toBe(true);
  expect(await json(l.me(`/v1/kai/chat/messages/${last.id}/add-words`, 'POST'))).toEqual(body);
  const cards = (await db.execute(sql`select c.word from cards c join decks d on d.id = c.deck_id where d.user_id = ${l.sub} and d.kind = 'random' order by c.position`)).rows;
  expect(cards.map((c) => c.word)).toEqual(['manzana', 'pan', 'queso']);
  expect((await events(l.sub)).filter((e) => e.name === 'word_added')).toHaveLength(3);

  // A second list with a word they now have: only the others are to add.
  const again = await turn(l.me, { text: 'More: pan, leche', tab: true, manyWords: true });
  expect(again.messages.at(-1)!.words!.map((w) => [w.word, w.already])).toEqual([['pan', true], ['leche', false]]);
  expect(again.messages.at(-1)!.text).toBe('Here are your **1** words. Shall I add them all?');
  // Kai is told about the table it gave.
  await turn(l.me, { text: 'Thanks', tab: true, manyWords: true });
  expect(seen.at(-1)!.history.some((h) => h.text.includes('[word cards: pan = '))).toBe(true);
}, 60_000);

test('an app that cannot show a table gets one word card; "Add all" on a line with no list is refused', async () => {
  const l = await learner();
  const words = ['uno', 'dos'].map((word) => ({ word, translation: `${word} en`, example: `Tengo **${word}**.`, exampleTranslation: 'x' }));
  kaiChat = { answer: async () => ({ lines: [{ text: 'Mira 🙂', translation: 'Look' }], words }) };
  const old = await turn(l.me, { text: 'Add uno and dos', tab: true });
  expect(old.messages.at(-1)!.words).toBeUndefined();
  expect(old.messages.at(-1)!.word).toMatchObject({ word: 'uno', already: false });
  expect(buildKaiPrompt(seen.at(-1)!).system).not.toContain('"words"');
  expect((await l.me(`/v1/kai/chat/messages/${old.messages.at(-1)!.id}/add-words`, 'POST')).status).toBe(409);
  expect((await l.me(`/v1/kai/chat/messages/${crypto.randomUUID()}/add-words`, 'POST')).status).toBe(404);
  expect((await l.me('/v1/kai/chat/messages/not-an-id/add-words', 'POST')).status).toBe(404);
  // One good word in the list: one card, also for an app that can show a table.
  kaiChat = { answer: async () => ({ lines: [{ text: 'Mira 🙂', translation: 'Look' }], words: [words[1], { word: '' }] }) };
  const one = await turn(l.me, { text: 'Add dos', tab: true, manyWords: true });
  expect(one.messages.at(-1)!.words).toBeUndefined();
  expect(one.messages.at(-1)!.word).toMatchObject({ word: 'dos' });
  // Another learner cannot add this learner's words.
  kaiChat = { answer: async () => ({ lines: [{ text: 'Mira 🙂', translation: 'Look' }], words }) };
  const table = await turn(l.me, { text: 'Add uno and dos', tab: true, manyWords: true });
  const other = await learner();
  expect((await other.me(`/v1/kai/chat/messages/${table.messages.at(-1)!.id}/add-words`, 'POST')).status).toBe(404);
}, 60_000);

// ---- 94: the teaching moments ----
test('the day\'s opener teaches: adding a word on day 1, making a deck two days later, then the kinds go on; nothing is taught twice in two weeks', async () => {
  const l = await learner();
  // Day 1 (Hamid, 2026-12-09): the learner's first opener is a lesson, not a kind.
  const word = await opener(l.me);
  expect(word.opener!.kind).toBe('teach_word');
  expect(word.messages.map((m) => m.text)).toEqual(['Did you know you can **add your own words**? Tell me one you’d like to learn ✏️']);
  expect((await json<Chat>(l.me('/v1/kai/chat'))).choices.map((c) => c.text)).toEqual(['Surprise me', 'Maybe later']);
  expect(written).toHaveLength(0); // no model call for a teaching moment
  expect((await events(l.sub)).filter((e) => e.name === 'taught')).toEqual([{ name: 'taught', details: { what: 'add_word', by: 'opener' } }]);
  // The learner answers it with a word: Kai knows what it asked, and the opener counts as answered.
  const t = await turn(l.me, { text: 'How do I say para llevar', tab: true, manyWords: true });
  expect(seen.at(-1)!.tab!.opener).toMatchObject({ kind: 'teach_word', tapped: false });
  expect(buildKaiPrompt(seen.at(-1)!).user).toContain('You told them they can add their own words');
  expect(t.messages.at(-1)!.word).toMatchObject({ word: 'para llevar' });
  expect((await opener(l.me)).opener!.answered).toBe(true);
  // The next day is not a second lesson. Kai chat step 1 (2026-12-14): the learner wrote the day before, so Kai
  // picks that talk up; on other days the message is a word note. The kinds no longer take turns.
  nextDay();
  expect((await opener(l.me)).opener!.kind).toBe('yesterday');
  nextDay();
  const deck = await opener(l.me);
  expect(deck.opener!.kind).toBe('teach_deck');
  expect(deck.messages.map((m) => m.text)).toEqual(['You can make a **deck** on any topic 📚 Which topic?']);
  expect((await json<Chat>(l.me('/v1/kai/chat'))).choices.map((c) => c.text)).toEqual(['Travel', 'Food', 'My work']);
  kaiChat = { answer: async (c) => (seen.push(c), { lines: [{ text: 'A deck about **food**? 🍳', translation: 'x' }], decks: [{ topic: 'Food', title: 'Food', titleTranslation: 'Comida', reason: 'You asked', wordCount: 10 }] }) };
  const idea = await turn(l.me, { text: 'Food', tab: true });
  expect(seen.at(-1)!.tab!.opener).toMatchObject({ kind: 'teach_deck', tapped: true });
  expect(buildKaiPrompt(seen.at(-1)!).user).toContain('Offer 1 deck idea');
  expect((idea.messages.at(-1) as Message & { decks?: unknown[] }).decks).toHaveLength(1);
  // For the next 10 days nothing is taught: each thing comes again only after 14 days.
  const kinds: string[] = [];
  for (let d = 0; d < 10; d++) {
    nextDay();
    kinds.push((await opener(l.me)).opener!.kind);
  }
  expect(kinds.filter((k) => k.startsWith('teach_'))).toEqual([]);
  // 14 days after the first lesson, a learner who still never added a word hears it again.
  nextDay(2);
  expect((await opener(l.me)).opener!.kind).toBe('teach_word');
}, 180_000);

test('a learner who added a word is not taught it, on day 1 too; with both done no lesson comes again', async () => {
  const l = await learner();
  // They add a word before the day's opener is made (Kai's chat opens from a card too).
  const t = await turn(l.me, { text: 'How do I say para llevar', tab: true, manyWords: true });
  expect((await l.me(`/v1/kai/chat/messages/${t.messages.at(-1)!.id}/add-word`, 'POST')).status).toBe(200);
  // Day 1 and they added a word: the lesson is the deck.
  expect((await opener(l.me)).opener!.kind).toBe('teach_deck');
  const deck = await l.me('/v1/decks', 'POST', { topic: 'Sports' });
  expect((await l.me(`/v1/decks/${(await json<{ id: string }>(deck)).id}/generate`, 'POST')).status).toBe(200);
  // Both done: no lesson again, ever.
  nextDay(20);
  expect((await opener(l.me)).opener!.kind).not.toMatch(/^teach_/);
  nextDay(20);
  expect((await opener(l.me)).opener!.kind).not.toMatch(/^teach_/);
}, 60_000);

// Hamid, 2026-12-09: once the learner did the thing, Kai never teaches it again.
test('a lesson the learner then did never comes back: taught on day 1, a word added, and not again after 14 days', async () => {
  const l = await learner();
  expect((await opener(l.me)).opener!.kind).toBe('teach_word');
  const t = await turn(l.me, { text: 'How do I say para llevar', tab: true, manyWords: true });
  expect((await l.me(`/v1/kai/chat/messages/${t.messages.at(-1)!.id}/add-word`, 'POST')).status).toBe(200);
  // 30 days: the 14 days are long over and it was taught once only, but they did it.
  const kinds: string[] = [];
  for (let d = 0; d < 30; d++) {
    nextDay();
    kinds.push((await opener(l.me)).opener!.kind);
  }
  expect(kinds).not.toContain('teach_word');
  expect(kinds).toContain('teach_deck'); // the thing they never did is still taught
  // In a talk too: Kai's plan has only the deck.
  nextDay(20);
  await turn(l.me, { text: 'What else can you do?', tab: true });
  const system = buildKaiPrompt(seen.at(-1)!).system;
  expect(system).not.toContain('never added a word of their own');
  // The word is removed later: it still counts as done.
  await db.execute(sql`update cards set removed_at = now() where deck_id in (select id from decks where user_id = ${l.sub} and kind = 'random')`);
  nextDay(20);
  expect((await opener(l.me)).opener!.kind).not.toBe('teach_word');
}, 180_000);

test('Kai may bring a lesson up in a talk: it is in its plan, it is counted, and then the opener does not repeat it', async () => {
  const l = await learner();
  const t = await turn(l.me, { text: 'What else can you do?', tab: true });
  const asked = seen.at(-1)!;
  expect(buildKaiPrompt(asked).system).toContain('Teaching moments');
  expect(buildKaiPrompt(asked).system).toContain('never added a word of their own');
  expect(t.messages.at(-1)!.text).toContain('añadir tus propias palabras');
  expect((await events(l.sub)).filter((e) => e.name === 'taught')).toEqual([{ name: 'taught', details: { what: 'add_word', by: 'kai' } }]);
  // Right after it Kai has no lesson in its plan, and is told what it taught.
  await turn(l.me, { text: 'What else can you do?', tab: true });
  const after = buildKaiPrompt(seen.at(-1)!);
  expect(after.system).not.toContain('Teaching moments');
  expect(after.user).toContain('You already taught them about adding their own words (1 time');
  expect((await events(l.sub)).filter((e) => e.name === 'taught')).toHaveLength(1);
  // Day 1's opener still teaches (the 2 days do not count on day 1), but not the same lesson again: the other one.
  expect((await opener(l.me)).opener!.kind).toBe('teach_deck');
  // After day 1 the 2 days count: the next day's message is no lesson (Kai chat step 1: the pick-up of the talk).
  nextDay();
  expect((await opener(l.me)).opener!.kind).toBe('yesterday');
  // A lesson the model names when none is allowed is not counted.
  kaiChat = { answer: async () => ({ lines: [{ text: 'You can add words!', translation: 'x' }], taught: 'add_word' }) };
  await turn(l.me, { text: 'ok', tab: true, asked: 'add_word' });
  expect((await events(l.sub)).filter((e) => e.name === 'taught')).toHaveLength(2);
}, 60_000);

// ---- 95: Kai is one chat, with a memory ----
test('the onboarding chat joins the Kai thread once, in order, and Kai knows where each line was said', async () => {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', { ...profile, wordsPerDay: 5 })).status).toBe(200);
  const turns = [{ from: 'kai', text: 'What do you do?' }, { from: 'user', text: 'I am a nurse' }, { from: 'kai', text: 'What is your goal?' }];
  // Not done yet: nothing is kept.
  expect((await json<{ done: boolean }>(me('/v1/kai/onboarding', 'POST', { turns }))).done).toBe(false);
  expect((await json<Chat>(me('/v1/kai/chat'))).messages).toEqual([]);
  const all = [...turns, { from: 'user', text: 'Talk to patients' }];
  expect((await json<{ done: boolean }>(me('/v1/kai/onboarding', 'POST', { turns: all }))).done).toBe(true);
  const chat = await json<Chat>(me('/v1/kai/chat'));
  expect(chat.messages.map((m) => [m.from, m.text, m.source])).toEqual([
    ['kai', 'What do you do?', 'onboarding'],
    ['user', 'I am a nurse', 'onboarding'],
    ['kai', 'What is your goal?', 'onboarding'],
    ['user', 'Talk to patients', 'onboarding'],
    ['kai', 'Thanks! I know enough now.', 'onboarding'],
  ]);
  expect(chat.messages.at(-1)!.translation).toBe('Gracias.');
  // Asked again (a retry, a restart): still one copy.
  expect((await me('/v1/kai/onboarding', 'POST', { turns: all })).status).toBe(200);
  expect((await json<Chat>(me('/v1/kai/chat'))).messages).toHaveLength(5);
  // The Kai tab goes on in the same thread: Kai reads the first chat, and its first hello there is still a first visit.
  expect((await me('/v1/profile/chat', 'PUT', { name: 'Maya', occupation: 'nurse', goal: 'talk to patients', firstWords: 'hospital words' })).status).toBe(200);
  tick();
  await json(me('/v1/kai/chat/turns', 'POST', { open: true }));
  expect(seen.at(-1)).toMatchObject({ opening: true, firstVisit: true });
  await turn(me, { text: 'Hi Kai', tab: true });
  const ctx = seen.at(-1)!;
  expect(ctx.history[1]).toMatchObject({ from: 'user', text: 'I am a nurse', place: 'in your first chat, the onboarding' });
  const prompt = buildKaiPrompt(ctx).user;
  expect(prompt).toContain('Learner (in your first chat, the onboarding): I am a nurse');
  // The memory: the answers of the first chat.
  expect(ctx.memory!.onboarding).toEqual({ job: 'nurse', goal: 'talk to patients', targetDate: null, targetNote: null, firstWords: 'hospital words' });
  expect(prompt).toContain('What you remember about them');
  expect(prompt).toContain('what they do: nurse');
  expect(prompt).toContain('what they wanted to learn first: hospital words');
}, 60_000);

test('the Kai button on a card: Kai\'s line about the word is saved with its card, and Kai knows the word', async () => {
  const l = await learner();
  const card = l.words[0]!;
  const t = await turn(l.me, { text: `Make a sentence with “${card.word}”`, tab: true, cardId: card.id });
  expect(t.userMessage!.text).toBe(`Make a sentence with “${card.word}”`);
  const chat = await json<Chat>(l.me('/v1/kai/chat'));
  const at = chat.messages.findIndex((m) => m.id === t.userMessage!.id);
  expect(chat.messages[at - 1]).toMatchObject({ from: 'kai', text: `Let’s look at **${card.word}**. What do you want to do with it?`, source: 'card', card: { cardId: card.id, word: card.word, stage: expect.any(Number) } });
  expect(chat.messages[at - 1]!.card!.translation).toBeTruthy();
  expect(seen.at(-1)!.tab!.card).toMatchObject({ word: card.word });
  expect(buildKaiPrompt(seen.at(-1)!).user).toContain(`The learner opened you from their card of "${card.word}"`);
  // Another learner's card, or no card: a normal turn, no line about a word.
  const other = await learner();
  await turn(other.me, { text: 'Hello', tab: true, cardId: card.id });
  expect((await json<Chat>(other.me('/v1/kai/chat'))).messages.some((m) => m.card)).toBe(false);
  expect((await other.me('/v1/kai/chat/turns', 'POST', { text: 'Hello', cardId: card.id })).status).toBe(400); // cardId comes with tab
}, 60_000);

test('a Make a sentence talk on a card joins the Kai thread: Kai\'s ask once, the sentence, Kai\'s feedback', async () => {
  const l = await learner();
  const card = l.words[0]!;
  tick();
  expect((await l.me(`/v1/cards/${card.id}/use-it`, 'POST', { sentence: `I really like the ${card.word} here.` })).status).toBe(200);
  let chat = await json<Chat>(l.me('/v1/kai/chat'));
  expect(chat.messages[0]).toMatchObject({ from: 'kai', text: `Write one sentence with **${card.word}**. I’ll check it for you.`, source: 'card', card: { cardId: card.id } });
  expect(chat.messages[1]).toMatchObject({ from: 'user', text: `I really like the ${card.word} here.`, source: 'card' });
  expect(chat.messages.slice(2).every((m) => m.from === 'kai' && m.source === 'card')).toBe(true);
  expect(chat.messages.length).toBeGreaterThanOrEqual(3);
  const first = chat.messages.length;
  // A second try on the same card goes on in the same talk: Kai's ask is not said again.
  tick();
  expect((await l.me(`/v1/cards/${card.id}/use-it`, 'POST', { sentence: `The ${card.word} is very good today.` })).status).toBe(200);
  chat = await json<Chat>(l.me('/v1/kai/chat'));
  expect(chat.messages.filter((m) => m.text.startsWith('Write one sentence with'))).toHaveLength(1);
  expect(chat.messages.length).toBeGreaterThan(first);
  // In the Kai tab, Kai reads that talk and knows where it was.
  await turn(l.me, { text: 'Hi Kai', tab: true });
  expect(seen.at(-1)!.history.some((h) => h.place === `on their card of "${card.word}"` && h.from === 'user')).toBe(true);
}, 60_000);

test('Kai\'s memory: what it asked before, how the learner behaves, and what they did', async () => {
  const l = await learner();
  const a = await opener(l.me);
  await turn(l.me, { text: 'Tell me more', tab: true });
  nextDay();
  const b = await opener(l.me); // day 2: a kind, not answered (the lesson was day 1's opener)
  await turn(l.me, { text: 'I work in a hospital', tab: true, asked: 'add_word' });
  const m = seen.at(-1)!.memory!;
  expect(m.asked.map((x) => [x.day, x.kind, x.answered])).toEqual([['2026-12-03', b.opener!.kind, false], ['2026-12-02', 'teach_word', true]]);
  expect(m.asked.map((x) => x.read)).toEqual([false, true]); // Kai chat step 1: read or not (the tab was never opened on day 2)
  expect(a.opener!.kind).toBe('teach_word');
  expect(b.opener!.kind).not.toMatch(/^teach_/);
  expect(m.behaviour).toMatchObject({ activeDays: 1, swipes: { gotIt: 5, hard: 0, tooEasy: 0 }, openers: { shown: 2, answered: 1 }, wordsAdded: 0, decksMade: 0 });
  expect(m.teach).toMatchObject({ addedWord: false, madeDeck: false });
  expect(m.teach.taught).toHaveLength(1);
  const prompt = buildKaiPrompt(seen.at(-1)!).user;
  expect(prompt).toContain('Your daily messages to them before (newest first): 2026-12-03');
  expect(prompt).toContain('(not read)');
  expect(prompt).toContain('they practiced on 1 of the last 7 days');
  expect(prompt).toContain('they answered 1 of your last 2 openers');
  // Kai's own notes are still its notes (one memory, not two).
  expect(prompt).toContain('Your notes about them');
  expect(seen.at(-1)!.notes.some((n) => n.includes('I work in a hospital'))).toBe(false); // saved by this turn, read by the next
  await turn(l.me, { text: 'ok', tab: true });
  expect(seen.at(-1)!.notes.some((n) => n.includes('I work in a hospital'))).toBe(true);
}, 60_000);
