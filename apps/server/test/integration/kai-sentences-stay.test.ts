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
import { fixtureDeckMaker } from '../../src/llm/fixture.js';
import { fixtureKaiChat, type KaiChat } from '../../src/llm/kai-chat.js';
import type { OpenerWriter } from '../../src/llm/kai-opener.js';
import { fixtureNoteChecker, type NoteWriter } from '../../src/llm/kai-note.js';
import type { UseItJudge } from '../../src/llm/use-it.js';
import type { WordAsker } from '../../src/llm/ask-word.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs, type PlanDeps } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { inlineSpareJobs } from '../../src/review/spare.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';


// Hamid, 2026-12-15 (said before on 2026-12-14): an example sentence, and an option that helps the learner write one, are
// never translated, whatever the translation switch says. Here every place that writes a translation is handed a model
// that translates everything, and the server puts it right: the daily note, its example, "about me", the older openers,
// the chat, Make a sentence in the chat and on a card, and a question about a word.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-kai-sentences-stay-`);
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
let signIn: (sub: string, old?: boolean) => Promise<Call>;
let kaiChat: KaiChat = fixtureKaiChat;

const FA = 'من دیروز پیدا کردم.'; // any Persian sentence
const example = (w: string) => `We talked about ${w} yesterday.`;
const about = (w: string) => `I like ${w} a lot`;
const noteWriter: NoteWriter = {
  write: async (i) => {
    const w = i.words[0]!.word;
    return { pick: 0, lines: [{ text: `**${w}** is a useful word.`, translation: `${w} کلمه‌ی خوبیه.` }, { text: `People say: "${example(w)}"`, translation: `مردم میگن: دیروز درباره‌ی ${w} حرف زدیم.` }], example: { text: example(w), translation: `دیروز درباره‌ی ${w} حرف زدیم.` }, second: null, about: { text: about(w), translation: `من ${w} رو خیلی دوست دارم` } };
  },
};
const openerWriter: OpenerWriter = {
  write: async (i) => {
    const w = i.word?.word ?? 'it';
    return { lines: [{ text: `Make a sentence with **${w}** ✍️`, translation: `با ${w} یه جمله بساز` }], choices: [{ text: `Yesterday ${w}…`, translation: `دیروز ${w}…` }, { text: 'Show me an example', translation: 'یه مثال نشونم بده' }] };
  },
};
const judge: UseItJudge = {
  check: async ({ word: w }) => ({ good: true, lines: ['Great!', example(w)], translations: ['عالی!', `دیروز درباره‌ی ${w} حرف زدیم.`], examples: [example(w)], followUp: 'Why “yesterday”?', followUpTranslation: 'چرا yesterday؟' }),
};
const wordAsker: WordAsker = { ask: async ({ word: w }) => ({ lines: ['Sure!', example(w)], translations: ['حتماً!', FA], examples: [] }) };

beforeAll(async () => {
  const t = await makeTestKeys();
  const tabDeps = { store: createKaiTabStore(db), writer: openerWriter, script: scriptReader({}), cards, useItJudge: judge, teach: false };
  const appWith = (kaiTab: ReturnType<typeof createKaiTab>) => createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), spareJobs, widget: createWidgetStore(db), reviewNow: () => now, kai: createKaiStore(db), kaiChat: { answer: (c) => kaiChat.answer(c) }, kaiNow: () => now, randomWords: createRandomWordsStore(db), kaiTab, deckMaker: fixtureDeckMaker, useItJudge: judge, wordAsker });
  const now2 = appWith(createKaiTab({ ...tabDeps, noteWriter, noteChecker: fixtureNoteChecker, waitMs: 5000 }));
  const before = appWith(createKaiTab({ ...tabDeps, note: false }));
  signIn = async (sub, old = false) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC' };
    return async (path, method = 'GET', body) => (old ? before : now2).request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
beforeEach(() => {
  now = START;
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
async function learner(old = false) {
  const sub = crypto.randomUUID();
  const me = await signIn(sub, old);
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
  return { sub, me, words: first.items.filter((i) => i.kind === 'card').map((i) => i.card) };
}
const turn = (me: Call, body: object) => (tick(), json<Turn>(me('/v1/kai/chat/turns', 'POST', body)));
const opener = (me: Call) => (tick(), json<{ opener: { kind: string; word?: string } | null; messages: Message[] }>(me('/v1/kai/opener', 'POST')));
const choicesOf = async (me: Call) => (await json<Chat>(me('/v1/kai/chat'))).choices;
// A sentence shows as itself; everything else has its Persian line.
const expectStays = (lines: { text: string; translation: string | null }[], sentence: string) => {
  const at = lines.filter((l) => l.text.replaceAll('**', '').includes(sentence));
  expect(at).toHaveLength(1);
  expect(at[0]!.translation).toBe(at[0]!.text);
  for (const l of lines) if (l !== at[0]) expect(l.translation).toMatch(PERSIAN);
};

test('the daily note: its sentence, its "Show me an example" and the learner’s own "about me" line stay in English', async () => {
  const l = await learner();
  let seenAbout = false;
  for (let day = 0; day < 6 && !seenAbout; day++) { // "about me" and the quiz take turns by day
    now = new Date(START.getTime() + day * 86_400_000);
    const a = await opener(l.me);
    const w = a.opener?.word;
    if (!w || a.opener?.kind !== 'note') continue; // the pick-up of the last talk
    expectStays(a.messages, example(w));
    const choices = await choicesOf(l.me);
    for (const c of choices) {
      if (c.text === about(w)) expect([(seenAbout = true), c.translation]).toEqual([true, null]);
      else expect(c.translation).toMatch(PERSIAN);
    }
    const ex = await turn(l.me, { text: 'Show me an example', tab: true });
    expect(ex.messages).toHaveLength(1);
    expectStays(ex.messages, example(w));
    for (const c of ex.choices) expect(c.translation).toMatch(PERSIAN);
  }
  expect(seenAbout).toBe(true);
}, 60_000);

test('an opener that asks for a sentence: the start of one stays in English, the command is translated', async () => {
  const l = await learner(true);
  let found = false;
  for (let day = 0; day < 14 && !found; day++) {
    now = new Date(START.getTime() + day * 86_400_000);
    const a = await opener(l.me);
    const choices = await choicesOf(l.me);
    const start = choices.find((c) => c.text === `Yesterday ${a.opener?.word}…`);
    if (!start) continue;
    found = true;
    expect(start.translation).toBeNull();
    expect(choices.find((c) => c.text === 'Show me an example')!.translation).toMatch(PERSIAN);
  }
  expect(found).toBe(true);
}, 60_000);

test('the chat, while Kai waits for a sentence: every option that helps to write stays; then the judged sentence', async () => {
  const l = await learner();
  const w = l.words[0]!.word;
  kaiChat = { answer: async () => ({
    lines: [{ text: 'You can start like this:', translation: 'می‌تونی این‌طوری شروع کنی:' }, { text: example(w), translation: FA }],
    options: [about(w), 'Yesterday I…', 'Skip this word'], optionTranslations: [`من ${w} رو دوست دارم`, 'دیروز من…', 'این کلمه رو رد کن'], sentence: w,
  }) };
  const a = await turn(l.me, { text: 'Help me', tab: true, cardId: l.words[0]!.id });
  expectStays(a.messages, example(w));
  expect(a.choices.map((c) => c.translation)).toEqual([null, null, 'این کلمه رو رد کن']);
  // A tap on a translated option: Kai is told which of its options it was.
  let option: string | undefined;
  const same = kaiChat;
  kaiChat = { answer: async (c) => ((option = c.tab?.option), { lines: [{ text: 'Your turn!', translation: 'نوبت توئه!' }], options: ['Use it in a sentence', 'Another example'], optionTranslations: ['با آن یک جمله بساز', 'یک مثال دیگر'], sentence: w }) };
  await turn(l.me, { text: 'Hello Kai', tab: true });
  await turn(l.me, { text: 'با آن یک جمله بساز', tab: true });
  expect(option).toBe('Use it in a sentence');
  kaiChat = same;
  const b = await turn(l.me, { text: `I saw ${w} at work today.`, tab: true });
  expect(b.review).toBeDefined();
  expectStays(b.messages, example(w));
  expect(b.choices[0]).toMatchObject({ text: 'Why “yesterday”?', translation: 'چرا yesterday؟' });
  for (const c of b.choices) expect(c.translation).toMatch(PERSIAN);
}, 60_000);

test('Make a sentence on a card, and a question about a word', async () => {
  const l = await learner();
  expect((await l.me('/v1/profile/chat', 'PUT', { name: 'Hamid', chatLanguage: 'target' })).status).toBe(200);
  const card = l.words[0]!;
  type Said = { lines: string[]; translations?: string[] };
  const pairs = (r: Said) => r.lines.map((text, i) => ({ text, translation: r.translations?.[i] ?? null }));
  expectStays(pairs(await json<Said>(l.me(`/v1/cards/${card.id}/use-it`, 'POST', { sentence: `I saw ${card.word} at work.` }))), example(card.word));
  expectStays(pairs(await json<Said>(l.me(`/v1/cards/${card.id}/use-it`, 'POST', { sentence: 'another example' }))), example(card.word));
  // The model did not name its example here: the learner's own ask says there is one.
  expectStays(pairs(await json<Said>(l.me(`/v1/cards/${card.id}/ask`, 'POST', { question: 'Give me an example' }))), example(card.word));
}, 60_000);

// Found with the real model on 2026-12-15: "Give me a few ways to start" got a hello and three starts = four lines. The
// whole answer was refused twice, and the learner saw "Kai is not here".
test('one line too many: the first three are shown, the answer is not lost and not asked for again', async () => {
  const l = await learner();
  const w = l.words[0]!.word;
  let calls = 0;
  const starts = [`I like ${w}…`, `There is ${w}…`, `We need ${w}…`];
  kaiChat = { answer: async () => (calls++, { lines: [{ text: 'Here are three starts:', translation: 'این هم سه شروع:' }, ...starts.map((text) => ({ text, translation: FA }))], options: starts, optionTranslations: [null, null, null], sentence: w }) };
  const a = await turn(l.me, { text: 'Give me a few ways to start', tab: true, cardId: l.words[0]!.id });
  expect(calls).toBe(1);
  expect(a.messages.map((m) => m.text.replaceAll('**', ''))).toEqual(['Here are three starts:', ...starts.slice(0, 2)]);
  expect(a.choices.map((c) => c.translation)).toEqual([null, null, null]);
}, 60_000);
