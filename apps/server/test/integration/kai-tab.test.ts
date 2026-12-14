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
import { createKaiTab, type KaiTab } from '../../src/kai/tab.js';
import { createKaiTabStore } from '../../src/kai/tab-store.js';
import { scriptReader } from '../../src/kai/script.js';
import { fixtureSheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureDeckMaker, fixtureUseItJudge } from '../../src/llm/fixture.js';
import { fixtureKaiChat, type KaiChat, type KaiContext } from '../../src/llm/kai-chat.js';
import { fixtureNoteChecker, fixtureNoteWriter, type NoteChecker, type NoteWriter, type NoteWriterInput } from '../../src/llm/kai-note.js';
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
// Kai chat step 1: the note's writer and checker (stand-ins a test can replace), and what the writer was asked.
let noted: NoteWriterInput[] = [];
let noteWriter: NoteWriter = fixtureNoteWriter;
let noteChecker: NoteChecker = fixtureNoteChecker;
let kaiTab: KaiTab;
let signInOld: (sub: string) => Promise<Call>; // a server with KAI_NOTE=false
let signInBefore: (sub: string) => Promise<Call>; // a server with KAI_TALK=false (part B off)
const profiles = createProfilesStore(db);

beforeAll(async () => {
  const t = await makeTestKeys();
  // teach: false = the day's opener never teaches here; these tests check the kinds' turn. The teaching moments (build 12) have their own tests in kai-b12.test.ts.
  const tabDeps = { store: createKaiTabStore(db), writer: { write: (i: OpenerInput) => (written.push(i), writer.write(i)) }, script: scriptReader({}), cards, useItJudge: fixtureUseItJudge, teach: false };
  // waitMs: the tests' models answer at once; a test with a slow one sees the safe note after 0.3 s, not 25.
  kaiTab = createKaiTab({ ...tabDeps, noteWriter: { write: (i) => (noted.push(i), noteWriter.write(i)) }, noteChecker: { check: (i) => noteChecker.check(i) }, waitMs: 300 });
  const appWith = (tab: KaiTab) => createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles, decks: createDecksStore(db), cards, pictures, learnerPlan: plan, planJobs: inlinePlanJobs(deps), spareJobs, widget: createWidgetStore(db), reviewNow: () => now, kai, kaiChat: { answer: (c) => (seen.push(c), kaiChat.answer(c)) }, kaiNow: () => now, randomWords: createRandomWordsStore(db), kaiTab: tab, deckMaker: fixtureDeckMaker });
  const signer = (app: ReturnType<typeof appWith>) => async (sub: string): Promise<Call> => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
  signIn = signer(appWith(kaiTab));
  signInOld = signer(appWith(createKaiTab({ ...tabDeps, note: false })));
  signInBefore = signer(appWith(createKaiTab({ ...tabDeps, talk: false, waitMs: 300 })));
}, 30_000);
beforeEach(() => {
  now = START;
  written = [];
  seen = [];
  writer = fixtureOpenerWriter;
  kaiChat = fixtureKaiChat;
  noted = [];
  noteWriter = fixtureNoteWriter;
  noteChecker = fixtureNoteChecker;
});
afterAll(() => pool.end());

type Card = { id: string; deckId: string; word: string; stage: number };
type Item = { kind: 'card' | 'check'; card: Card; check?: { id: string; answer: number } };
type Round = { items: Item[] };
type Plan = { decks: { id: string }[] };
type Choice = { text: string; translation: string | null; action: string | null; kind?: string };
type Message = { id: string; from: 'kai' | 'user'; text: string; translation: string | null; word?: { word: string; already: boolean; added: boolean }; opener?: { id: string; kind: string }; sentence?: { cardId: string; word: string } };
type Opener = { opener: { id: string; kind: string; day: string; answered: boolean; word?: string; cardId?: string; noteKind?: string; asks?: boolean } | null; messages: Message[]; removed: string[] };
type Chat = { messages: Message[]; choices: Choice[] };
type Turn = { userMessage: Message | null; messages: Message[]; options: string[]; choices: Choice[]; action?: string | null; review?: { cardId: string; word: string; good: boolean; counted: boolean; stage: number } };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
const tick = () => (now = new Date(now.getTime() + 1000));

// A learner with a fresh plan who did their first round: 5 new words, all Got it, the 2 checks right.
async function learner(opts: { profile?: boolean; old?: boolean; before?: boolean; cefr?: string } = {}) {
  const sub = crypto.randomUUID();
  const me = await (opts.old ? signInOld : opts.before ? signInBefore : signIn)(sub);
  if (opts.profile === false) return { sub, me, words: [] as Card[] };
  expect((await me('/v1/profile', 'PUT', { ...profile, ...(opts.cefr ? { cefr: opts.cefr } : {}), wordsPerDay: 5 })).status).toBe(200);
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
const openTab = async (me: Call) => expect((await me('/v1/kai/events', 'POST', { name: 'tab_opened' })).status).toBe(204);
const rows = async (sub: string) => (await db.execute(sql`select day, kind, note_kind, word, asks, "check", read_at, learned from kai_openers where user_id = ${sub} order by day`)).rows as { day: string; kind: string; note_kind: string | null; word: string | null; asks: boolean; check: { verdict: string; tries: number; model: string | null; problem?: string } | null; read_at: Date | null; learned: number | null }[];
// More planted words, so a learner does not run out of words for notes, or passes a praise step.
const plant = (sub: string, n: number) => db.execute(sql`update cards set stage = 1, planted_at = ${now.toISOString()}, due_at = ${new Date(now.getTime() + DAY).toISOString()} where id in (select c.id from cards c join decks d on d.id = c.deck_id where d.user_id = ${sub} and c.planted_at is null and c.translation <> '' order by d.position, c.position limit ${n})`);
const MID = ['close_word', 'second_meaning', 'common_mistake', 'family'];

// Kai chat step 1 (Hamid, 2026-12-14): the daily message is a note about a learned word, made ahead by a job. The
// dot is on while it is not read. A note never read is replaced the next day; a read one stays, also with no tap.
test('one note a day, made once and ahead; the dot; a note never read is replaced the next day; a read one stays', async () => {
  const l = await learner();
  // The app starts: the dot route never waits, it starts the job.
  expect(await json(l.me('/v1/kai/dot'))).toEqual({ dot: false, opener: 'new', notice: false, note: 'making' });
  await kaiTab.idle();
  expect(await json(l.me('/v1/kai/dot'))).toEqual({ dot: true, opener: 'waiting', notice: false, note: 'ready' });
  const a = await opener(l.me);
  expect(a.opener).toMatchObject({ kind: 'note', noteKind: 'close_word', asks: false, day: '2026-12-02', answered: false });
  expect(a.opener!.cardId).toBeDefined();
  expect(l.words.map((w) => w.word)).toContain(a.opener!.word);
  expect(a.removed).toEqual([]);
  // What an old build reads: Kai lines, the last one with the opener and 2 or 3 options.
  expect(a.messages).toHaveLength(1);
  const last = a.messages.at(-1)!;
  expect(last).toMatchObject({ from: 'kai', text: `**${a.opener!.word}**: a close word 🌱`, opener: { id: a.opener!.id, kind: 'note' } });
  expect(last.translation).toContain(a.opener!.word); // the taught word stays in the translation
  const chat = await json<Chat>(l.me('/v1/kai/chat'));
  expect(chat.messages.map((m) => m.id)).toEqual(a.messages.map((m) => m.id));
  expect(chat.choices.map((c) => c.text)).toEqual(['Show me an example', `Make a sentence with “${a.opener!.word}”`, `+ Add “${a.opener!.word}-two”`]);
  expect(noted).toHaveLength(1);
  expect(noted[0]!.words.length).toBeLessThanOrEqual(5);
  expect(written).toHaveLength(0); // the old opener writer is not called for a note
  // Again the same day: the same note, no model call.
  const again = await opener(l.me);
  expect(again.opener!.id).toBe(a.opener!.id);
  expect(again.messages.map((m) => m.id)).toEqual(a.messages.map((m) => m.id));
  expect(noted).toHaveLength(1);

  // The next day: the Kai tab was never opened, so the note is replaced. Its lines leave the chat for good.
  nextDay();
  const b = await opener(l.me);
  expect(b.opener).toMatchObject({ kind: 'note', day: '2026-12-03', answered: false });
  expect(b.opener!.noteKind).not.toBe('close_word'); // never the same kind two days in a row
  expect(b.removed.sort()).toEqual(a.messages.map((m) => m.id).sort());
  expect((await opener(l.me)).removed.sort()).toEqual(b.removed.sort()); // asked again: the same answer
  expect((await json<Chat>(l.me('/v1/kai/chat'))).messages.map((m) => m.id)).toEqual(b.messages.map((m) => m.id));

  // The learner opens the Kai tab: read, the dot goes off. Nothing is tapped.
  await openTab(l.me);
  expect(await json(l.me('/v1/kai/dot'))).toEqual({ dot: false, opener: 'waiting', notice: false, note: 'read' });
  // Only a level message waits: the dot is on again.
  expect(await kaiTab.dot(profiles, { current: async () => ({}) as never }, l.sub, now, 'UTC')).toEqual({ dot: true, opener: 'waiting', notice: true, note: 'read' });

  // The next day: the read note stays in the chat, and its word gets no second note.
  nextDay();
  const c = await opener(l.me);
  expect(c.removed).toEqual([]);
  expect(c.opener!.word).not.toBe(b.opener!.word);
  expect(c.opener!.noteKind).not.toBe(b.opener!.noteKind);
  const ids = (await json<Chat>(l.me('/v1/kai/chat'))).messages.map((m) => m.id);
  for (const m of b.messages) expect(ids).toContain(m.id);
  expect(noted).toHaveLength(3);

  // "Show me an example": the sentence the check already read, with no model call. The note is answered.
  seen = [];
  const t = await turn(l.me, { text: 'Show me an example', tab: true });
  expect(seen).toHaveLength(0);
  expect(t.messages.at(-1)!.text).toBe(`I use ${c.opener!.word} every day.`);
  expect(t.choices.map((x) => x.text)).toEqual([`Make a sentence with “${c.opener!.word}”`, 'Tell me more']);
  expect((await opener(l.me)).opener).toMatchObject({ id: c.opener!.id, answered: true });

  // Kept with each note: its kind, the check's result, the learned-word count.
  expect((await rows(l.sub)).map((r) => [r.kind, r.check?.verdict, r.check?.tries, r.check?.model, r.learned])).toEqual([['note', 'pass', 1, 'claude-sonnet-5-5', 5], ['note', 'pass', 1, 'claude-sonnet-5-5', 5], ['note', 'pass', 1, 'claude-sonnet-5-5', 5]]);
  // Counted: shown and checked once per note, read once, answered once. No line of Kai or the learner is in an event.
  const all = await events(l.sub);
  expect(all.filter((e) => e.name === 'opener_shown').map((e) => e.details.kind)).toEqual(['note', 'note', 'note']);
  expect(all.filter((e) => e.name === 'note_checked').map((e) => [e.details.verdict, e.details.tries])).toEqual([['pass', 1], ['pass', 1], ['pass', 1]]);
  expect(all.filter((e) => e.name === 'note_read')).toEqual([{ name: 'note_read', details: { kind: b.opener!.noteKind } }]);
  expect(all.find((e) => e.name === 'opener_answered')).toMatchObject({ details: { kind: 'note', how: 'tapped' } });
}, 90_000);

test('two requests at once make one note; a slow model gives the safe note; the tab open while it is made = read', async () => {
  const l = await learner();
  // The dot and the message asked for at the same moment: one job, one note.
  const [, a, b] = await Promise.all([l.me('/v1/kai/dot'), json<Opener>(l.me('/v1/kai/opener', 'POST')), json<Opener>(l.me('/v1/kai/opener', 'POST'))]);
  await kaiTab.idle();
  expect(a.opener!.id).toBe(b.opener!.id);
  expect(noted).toHaveLength(1);
  expect(await rows(l.sub)).toHaveLength(1);

  // The next day the models are slow: the route waits (here 0.3 s, live 25 s), then gives the safe note. Never a 502.
  nextDay();
  noteWriter = { write: async (i) => (await new Promise((r) => setTimeout(r, 1200)), fixtureNoteWriter.write(i)) };
  const slow = await l.me('/v1/kai/opener', 'POST');
  expect(slow.status).toBe(200);
  const s = (await slow.json()) as Opener;
  expect(s.opener).toMatchObject({ kind: 'note', noteKind: 'safe', asks: false });
  expect(s.messages.map((m) => m.text)).toEqual([`You know **${s.opener!.word}**. Here it is in a sentence:`, expect.stringContaining(s.opener!.word!)]);
  expect((await json<Chat>(l.me('/v1/kai/chat'))).choices.map((c) => c.text)).toEqual([`Make a sentence with “${s.opener!.word}”`, `Quiz me on “${s.opener!.word}”`]);
  // The job ends later and saves nothing: the day still has the safe note, checked once.
  await kaiTab.idle();
  const day2 = (await rows(l.sub))[1]!;
  expect([day2.note_kind, day2.check]).toEqual(['safe', { verdict: 'fallback', tries: 0, model: null, problem: 'too slow' }]);
  expect((await events(l.sub)).filter((e) => e.name === 'note_checked')).toHaveLength(2);

  // The next day the learner is on the Kai tab when the note is made: it is saved as read, so no dot.
  nextDay();
  noteWriter = fixtureNoteWriter;
  await openTab(l.me);
  await opener(l.me);
  expect(await json(l.me('/v1/kai/dot'))).toMatchObject({ dot: false, note: 'read' });
  expect((await events(l.sub)).filter((e) => e.name === 'note_read')).toHaveLength(1);
}, 90_000);

test('KAI_NOTE=false: the kinds from before take turns, and nothing is made ahead', async () => {
  const l = await learner({ old: true });
  expect(await json(l.me('/v1/kai/dot'))).toEqual({ dot: true, opener: 'new', notice: false, note: null });
  expect(await rows(l.sub)).toHaveLength(0); // the dot started no job
  const a = await opener(l.me);
  expect(a.opener).toMatchObject({ kind: 'fun_fact', answered: false });
  expect(a.opener!.noteKind).toBeUndefined();
  expect(written).toHaveLength(1);
  expect(noted).toHaveLength(0);
  expect(await json(l.me('/v1/kai/dot'))).toEqual({ dot: true, opener: 'waiting', notice: false, note: null });
  nextDay();
  const b = await opener(l.me);
  expect(b.opener!.kind).toBe('quiz');
  expect(b.removed.sort()).toEqual(a.messages.map((m) => m.id).sort()); // not answered: replaced, as before
}, 90_000);

test('the fact check: a failed note is written again; two fails give the safe note; a word history that is not sure becomes usage', async () => {
  const l = await learner();
  // The checker fails the first try and passes the rewrite. The writer is told what was wrong.
  let checks = 0;
  noteChecker = { check: async () => (++checks === 1 ? { ok: false, sure: false, levelOk: true, problem: 'The close word is wrong.' } : { ok: true, sure: true, levelOk: true, problem: null }) };
  const a = await opener(l.me);
  expect(a.opener).toMatchObject({ kind: 'note', noteKind: 'close_word' });
  expect(noted.map((n) => n.problem)).toEqual([undefined, 'The close word is wrong.']);
  expect((await rows(l.sub))[0]!.check).toMatchObject({ verdict: 'rewritten', tries: 2 });
  // Two fails: the safe note, from the card's own example sentence.
  nextDay();
  noteChecker = { check: async () => ({ ok: false, sure: false, levelOk: true, problem: 'Not true.' }) };
  const b = await opener(l.me);
  expect(b.opener).toMatchObject({ kind: 'note', noteKind: 'safe' });
  expect(b.messages[0]!.text).toBe(`You know **${b.opener!.word}**. Here it is in a sentence:`);
  expect((await rows(l.sub))[1]!.check).toMatchObject({ verdict: 'fallback', tries: 2, model: null });
  // The model is down: still a message, never a 502.
  nextDay();
  noteWriter = { write: async () => Promise.reject(new Error('down')) };
  const c = await l.me('/v1/kai/opener', 'POST');
  expect(c.status).toBe(200);
  expect(((await c.json()) as Opener).opener).toMatchObject({ kind: 'note', noteKind: 'safe' });
  expect((await events(l.sub)).filter((e) => e.name === 'note_checked').map((e) => e.details.verdict)).toEqual(['rewritten', 'fallback', 'fallback']);
}, 90_000);

// Kai chat step 1: praise is rare. It comes when the learned-word count passes 10, 25, 50, 100 or another 100.
test('praise comes when the learned words pass a step, with the server numbers, and not the day after; the model failing gives the safe note', async () => {
  const l = await learner();
  expect((await opener(l.me)).opener!.kind).toBe('note'); // 5 words: no step yet
  nextDay();
  await plant(l.sub, 5); // 10 learned words now
  writer = { write: async (i) => ({ lines: [{ text: `You learned **${(i.praise?.learned ?? 0) + 1}** words!`, translation: 'x' }], choices: [{ text: 'Thanks!', translation: 'Gracias' }, { text: 'More', translation: 'Más' }] }) };
  const p = await opener(l.me);
  expect(p.opener!.kind).toBe('praise');
  expect(written.at(-1)!.praise).toMatchObject({ learned: 10 });
  // The model's number was wrong: the fixed line with the server's numbers.
  expect(p.messages.map((m) => m.text).join(' ')).toContain('**10**');
  expect(p.messages.map((m) => m.text).join(' ')).not.toContain('**11**');
  nextDay();
  expect((await opener(l.me)).opener!.kind).toBe('note'); // the same step never praises twice
  // A praise day when the model is down: a word note with no model call (the safe note), never the old quiz.
  const k = await learner();
  await opener(k.me);
  nextDay();
  await plant(k.sub, 5);
  noted = [];
  writer = { write: async () => Promise.reject(new Error('down')) };
  const f = await opener(k.me);
  expect(f.opener).toMatchObject({ kind: 'note', noteKind: 'safe' });
  expect(f.messages[0]!.text).toBe(`You know **${f.opener!.word}**. Here it is in a sentence:`);
  expect(noted).toHaveLength(0); // no second model for the same message
}, 90_000);

test('no profile: no opener, no dot; the events route takes tab_opened only', async () => {
  const l = await learner({ profile: false });
  expect(await opener(l.me)).toEqual({ opener: null, messages: [], removed: [] });
  expect(await json(l.me('/v1/kai/dot'))).toEqual({ dot: false, opener: null, notice: false, note: null });
  const k = await learner();
  expect((await k.me('/v1/kai/events', 'POST', { name: 'tab_opened' })).status).toBe(204);
  expect((await k.me('/v1/kai/events', 'POST', { name: 'opener_shown' })).status).toBe(400);
  expect((await events(k.sub)).map((e) => e.name)).toEqual(['tab_opened']);
}, 60_000);

test('a tab turn always ends with something to answer; without tab the turn is as before', async () => {
  const l = await learner();
  // The stand-in says "How interesting! Tell me more." with one option: fewer than 2 options.
  const plain = await turn(l.me, { text: 'I like music' });
  expect(plain.choices.map((c) => c.text)).toEqual(['Vamos a practicar']);
  const tab = await turn(l.me, { text: 'I like music', tab: true });
  expect(tab.choices.map((c) => c.text)).toEqual(['Vamos a practicar', 'Tell me more']);
  // Part B (Hamid, 2026-12-14): a question at the end is not enough any more: 2 or 3 options always.
  kaiChat = { answer: async () => ({ lines: [{ text: 'Do you play an **instrument**? 🎸', translation: '¿Tocas un instrumento?' }] }) };
  expect((await turn(l.me, { text: 'Yes', tab: true })).choices.map((c) => [c.text, c.kind])).toEqual([['Tell me more', 'more'], ['Quiz me', 'quiz']]);
  // No options and no question: the same two.
  kaiChat = { answer: async () => ({ lines: [{ text: 'Nice! 🎵', translation: '¡Bien!' }] }) };
  expect((await turn(l.me, { text: 'Guitar', tab: true })).choices.map((c) => c.text)).toEqual(['Tell me more', 'Quiz me']);
  // An option that is only a thanks or an OK is a dead end: it is dropped, and the turn still has 2.
  kaiChat = { answer: async () => ({ lines: [{ text: 'Guitars are great. 🎸', translation: 'x' }], options: ['Thanks!', 'Tell me a story'] }) };
  expect((await turn(l.me, { text: 'I love it', tab: true })).choices.map((c) => c.text)).toEqual(['Tell me a story', 'Tell me more']);
  // More than 3: the first 3.
  kaiChat = { answer: async () => ({ lines: [{ text: 'So many things! 🎶', translation: 'x' }], options: ['About rock', 'About jazz', 'About pop', 'About folk'] }) };
  expect((await turn(l.me, { text: 'More', tab: true })).choices.map((c) => c.text)).toEqual(['About rock', 'About jazz', 'About pop']);
  // Outside the tab nothing changes: a turn with no options has none.
  kaiChat = { answer: async () => ({ lines: [{ text: 'Do you play? 🎸', translation: 'x' }] }) };
  expect((await turn(l.me, { text: 'Hm' })).choices).toEqual([]);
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

test('praise with Persian digits is kept; a note answered with 👍 tells Kai it was a note and nothing was tapped', async () => {
  const l = await learner();
  const q = await opener(l.me);
  expect(q.opener!.kind).toBe('note');
  seen = [];
  await turn(l.me, { text: '👍', tab: true });
  expect(seen[0]!.tab).toMatchObject({ opener: { kind: 'note', note: 'close_word', word: q.opener!.word, tapped: false } });
  nextDay(5); // 5 days on: the learner did not write the day before, so no pick-up of the last talk
  await plant(l.sub, 5);
  writer = { write: async (i) => ({ lines: [{ text: `آفرین! **${String(i.praise!.learned).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!)}** کلمه 🎉`, translation: 'x' }], choices: [{ text: 'مرسی', translation: 'Gracias' }, { text: 'بیشتر', translation: 'Más' }] }) };
  const p = await opener(l.me);
  expect(p.opener!.kind).toBe('praise');
  expect(p.messages.at(-1)!.text).toContain('آفرین');
}, 90_000);

// The Kai chat review, proposals 3, 5, 10, 11 (Hamid: apply all of them, 2026-12-07).
test('"Quiz me" is a quiz in the chat, answered by the server; "Practice now" goes to Practice (b20)', async () => {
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
  expect(no.choices.map((c) => c.text)).toEqual(['Another quiz', 'Practice now']);
  const again = await turn(l.me, { text: 'Another quiz', tab: true });
  expect(again.choices).toHaveLength(3);
  const word2 = again.messages.at(-1)!.text.match(/\*\*(.+)\*\*/)![1]!;
  const meaning2 = (await db.execute(sql`select c.translation from cards c join decks d on d.id = c.deck_id where d.user_id = ${l.sub} and c.word = ${word2} limit 1`)).rows[0]!.translation as string;
  expect((await turn(l.me, { text: meaning2, tab: true })).messages.at(-1)!.text).toBe(`Right! ✅ **${word2}** = ${meaning2}`);
  const go = await turn(l.me, { text: 'Practice now', tab: true });
  expect(go.action).toBe('review');
  expect(go.choices).toEqual([]);
  expect(seen).toHaveLength(0);
}, 60_000);

test('the daily message knows the learner: job, last talk (picked up at most once a week), the name every other day; note kinds follow the level and never repeat', async () => {
  const l = await learner();
  await plant(l.sub, 10); // words for 10 days of notes
  await db.execute(sql`update profiles set occupation = 'nurse' where user_id = ${l.sub}`);
  kaiChat = { answer: async () => ({ lines: [{ text: 'Long shift today? 😴', translation: 'x' }] }) };
  await turn(l.me, { text: 'I am so tired after work', tab: true });
  nextDay();
  const days: NonNullable<Opener['opener']>[] = [];
  for (let i = 0; i < 10; i++) {
    const o = await opener(l.me);
    days.push(o.opener!);
    await turn(l.me, { text: 'ok', tab: true }); // the learner writes every day
    nextDay();
  }
  // They wrote the day before: Kai picks the talk up, but only once in 7 days.
  expect(days.map((d) => d.kind)).toEqual(['yesterday', 'note', 'note', 'note', 'note', 'note', 'note', 'yesterday', 'note', 'note']);
  expect(written).toHaveLength(2);
  expect(written[0]!.about).toMatchObject({ job: 'nurse', goal: 'travel' });
  expect(written[0]!.about!.lastTalk!.map((m) => m.text)).toContain('I am so tired after work');
  // The notes: the level's kinds (A2), never the same kind two days in a row, never a word twice, no quiz.
  const notes = days.filter((d) => d.kind === 'note');
  for (const n of notes) expect(MID).toContain(n.noteKind);
  notes.forEach((n, i) => i > 0 && expect(n.noteKind).not.toBe(notes[i - 1]!.noteKind));
  expect(new Set(notes.map((n) => n.word)).size).toBe(notes.length);
  // About 1 note in 4 asks for a sentence, never two in a row.
  expect(notes.map((n) => n.asks)).toEqual([false, false, false, true, false, false, false, true]);
  // The note writer knows the learner too, and which notes were given before.
  for (const n of noted) expect(n.about).toMatchObject({ job: 'nurse', goal: 'travel' });
  expect(noted.at(-1)!.given.map((g) => g.word)).toEqual(notes.slice(0, -1).map((n) => n.word).reverse());
  // The name is given on about half the days, not every day.
  const named = noted.filter((w) => w.name).length;
  expect(named).toBeGreaterThan(0);
  expect(named).toBeLessThan(noted.length);
}, 120_000);

test('a note that asks for a sentence: the typed sentence is judged, and Kai remembers its notes', async () => {
  const l = await learner();
  await db.execute(sql`insert into kai_openers (user_id, day, kind, note_kind, read_at) select ${l.sub}::uuid, d, 'note', k, now() from (values ('2026-11-28', 'close_word'), ('2026-11-29', 'second_meaning'), ('2026-11-30', 'common_mistake')) as v(d, k)`);
  const a = await opener(l.me);
  expect(a.opener).toMatchObject({ kind: 'note', noteKind: 'family', asks: true });
  expect(a.messages).toHaveLength(2);
  expect(a.messages.at(-1)!.sentence).toMatchObject({ cardId: a.opener!.cardId });
  expect((await json<Chat>(l.me('/v1/kai/chat'))).choices.map((c) => c.text)).toEqual(['Show me an example', `+ Add “${a.opener!.word}-two”`]);
  await openTab(l.me);
  const t = await turn(l.me, { text: `I really like my ${a.opener!.word} today.`, tab: true });
  expect(t.review).toMatchObject({ cardId: a.opener!.cardId, good: true });
  // Kai's memory: its daily messages (10 at most, with read or not), and the old note's lines when its word is named.
  nextDay(40);
  seen = [];
  await turn(l.me, { text: `what did you tell me about ${a.opener!.word}?`, tab: true, asked: 'add_word' });
  const m = seen.at(-1)!.memory!;
  expect(m.asked[0]).toMatchObject({ day: '2026-12-02', kind: 'note', note: 'family', word: a.opener!.word, read: true });
  expect(m.notesAbout).toEqual([{ day: '2026-12-02', word: a.opener!.word, lines: a.messages.map((x) => x.text) }]);
}, 90_000);

test('a note with a wrong shape (3 lines, or a word the server did not give) is written again; a new-word message offers a word for the job', async () => {
  const l = await learner();
  await db.execute(sql`update profiles set occupation = 'nurse' where user_id = ${l.sub}`);
  let tries = 0;
  noteWriter = { write: async (i) => { const good = (await fixtureNoteWriter.write(i)) as { lines: { text: string; translation: string }[] }; return ++tries === 1 ? { ...good, lines: [...good.lines, good.lines[0]!, good.lines[0]!] } : good; } };
  const w = await opener(l.me);
  expect(w.opener).toMatchObject({ kind: 'note', noteKind: 'close_word' });
  expect(w.messages).toHaveLength(1);
  expect(noted).toHaveLength(2);
  expect(noted[1]!.problem).toBeTruthy();
  expect((await rows(l.sub))[0]!.check).toMatchObject({ verdict: 'rewritten', tries: 2 });
  nextDay();
  tries = 0;
  noteWriter = { write: async (i) => ({ ...((await fixtureNoteWriter.write(i)) as object), pick: ++tries === 1 ? 9 : 0 }) };
  expect((await opener(l.me)).opener).toMatchObject({ kind: 'note' });
  expect((await rows(l.sub))[1]!.check).toMatchObject({ verdict: 'rewritten', tries: 2 });
  // The new-word message (no model) with a job has "A word for my job".
  await db.execute(sql`delete from kai_openers where user_id = ${l.sub}`);
  noteWriter = { write: async () => Promise.reject(new Error('down')) };
  noted = [];
  await db.execute(sql`update cards set stage = 0, planted_at = null where deck_id in (select id from decks where user_id = ${l.sub})`); // every word is new again
  const n = await opener(l.me);
  expect(n.opener!.kind).toBe('new_word');
  expect(noted).toHaveLength(0);
  expect((await json<Chat>(l.me('/v1/kai/chat'))).choices.map((c) => c.text)).toEqual(['Yes, one word', 'A word for my job', 'Not today']);
}, 120_000);

// ---- Kai chat step 1, part B (Hamid, 2026-12-14): the talk after the note ----
// The plan's level is read from the pick and the word test together (levelCode): a "brand new" learner is A0.
const beginner = (sub: string) => db.execute(sql`update profiles set level = 'brand_new', cefr = 'A1' where user_id = ${sub}`);
const kindsOf = (c: Choice[]) => c.map((x) => x.kind);
const stageOf = async (id: string) => ((await db.execute(sql`select stage from cards where id = ${id}`)).rows[0] as { stage: number }).stage;

test('a note\'s options, their order and kinds: B1 and C1 get a sentence, A1 the gap; a new word can be added', async () => {
  // (The stand-in's C1 note teaches no second word: its third option is the quiz or the one about the learner.)
  for (const [level, kinds] of [['B1', ['example', 'sentence', 'add']], ['C1', ['example', 'sentence', expect.stringMatching(/^(quiz|about)$/)]], ['A1', ['example', 'gap', 'add']]] as const) {
    now = START;
    const l = await learner({ cefr: level });
    if (level === 'A1') await beginner(l.sub);
    const a = await opener(l.me);
    expect(a.opener).toMatchObject({ kind: 'note' });
    const c = (await json<Chat>(l.me('/v1/kai/chat'))).choices;
    expect(kindsOf(c), level).toEqual(kinds);
    expect(c[0]!.text).toBe('Show me an example');
    expect(c[1]!.text).toBe(level === 'A1' ? 'Fill the gap' : `Make a sentence with “${a.opener!.word}”`);
    // An option that names a word names it in the learned language, also in its translation.
    if (level !== 'C1') {
      expect(c[2]!.text).toBe(`+ Add “${a.opener!.word}-two”`);
      expect(c[2]!.translation).toContain(`${a.opener!.word}-two`);
    }
  }
}, 120_000);

test('taps the server answers with no model call: the example, "+ Add", "Quiz me on …", "Another word"; each tap is counted by kind', async () => {
  const l = await learner();
  const a = await opener(l.me);
  await openTab(l.me);
  seen = [];
  // The example: the sentence written and checked with the note, then new options.
  const ex = await turn(l.me, { text: 'Show me an example', tab: true });
  expect(ex.messages.map((m) => m.text)).toEqual([expect.stringContaining(a.opener!.word!)]);
  expect(ex.choices.map((c) => [c.text, c.kind])).toEqual([[`Make a sentence with “${a.opener!.word}”`, 'sentence'], ['Tell me more', 'more']]);
  // "Make a sentence with …": the server asks, and the next typed text is the sentence.
  const ask = await turn(l.me, { text: `Make a sentence with “${a.opener!.word}”`, tab: true });
  expect(ask.messages.map((m) => m.text)).toEqual([`Your turn ✍️ Write one sentence with **${a.opener!.word}**.`]);
  expect(ask.messages.at(-1)!.sentence).toMatchObject({ cardId: a.opener!.cardId });
  expect(kindsOf(ask.choices)).toEqual(['example', 'skip']);
  expect(seen).toHaveLength(0);
  const events1 = (await events(l.sub)).filter((e) => e.name === 'option_tapped').map((e) => e.details.kind);
  expect(events1).toEqual(['example', 'sentence']);

  // A second learner: "+ Add" gives the new word's card with the add button.
  const m = await learner();
  const b = await opener(m.me);
  await openTab(m.me);
  seen = [];
  const add = await turn(m.me, { text: `+ Add “${b.opener!.word}-two”`, tab: true });
  expect(add.messages.at(-1)!.word).toMatchObject({ word: `${b.opener!.word}-two`, already: false, added: false });
  expect(add.choices.length).toBeGreaterThanOrEqual(2);
  expect((await m.me(`/v1/kai/chat/messages/${add.messages.at(-1)!.id}/add-word`, 'POST')).status).toBe(200);
  // "Another word": a sentence ask with another of their words.
  const other = await turn(m.me, { text: 'Tell me more', tab: true }); // the model: its answer has 2 or 3 options
  expect(other.choices.length).toBeGreaterThanOrEqual(2);
  expect(seen).toHaveLength(1);

  // A third learner, whose note has no new word: "Quiz me on …" asks about the note's word.
  noteWriter = { write: async (i) => ({ ...((await fixtureNoteWriter.write(i)) as object), second: null }) };
  const q = await learner();
  const c = await opener(q.me);
  await openTab(q.me);
  seen = [];
  const quizText = `Quiz me on “${c.opener!.word}”`;
  const choices = (await json<Chat>(q.me('/v1/kai/chat'))).choices;
  expect(choices.map((x) => x.kind)).toEqual(['example', 'sentence', expect.stringMatching(/^(quiz|about)$/)]);
  if (choices[2]!.kind === 'quiz') {
    expect(choices[2]!.text).toBe(quizText);
    const quiz = await turn(q.me, { text: quizText, tab: true });
    expect(quiz.messages.at(-1)!.text).toBe(`Do you know **${c.opener!.word}**? Tap its meaning 🤔`);
    expect(quiz.choices).toHaveLength(3);
  }
  expect(seen).toHaveLength(0);
}, 120_000);

test('"Fill the gap" (A1): the card\'s own example with a gap and 3 words; the right word is right; it is not a review', async () => {
  const l = await learner();
  await beginner(l.sub);
  const a = await opener(l.me);
  await openTab(l.me);
  seen = [];
  const before = await stageOf(a.opener!.cardId!);
  const gap = await turn(l.me, { text: 'Fill the gap', tab: true });
  expect(gap.messages.map((m) => m.text)).toEqual(['Which word fits in the gap? 🤔', expect.stringContaining('___')]);
  expect(gap.messages.at(-1)!.text.toLowerCase()).not.toContain(a.opener!.word!.toLowerCase());
  expect(gap.choices).toHaveLength(3);
  expect(gap.choices.map((c) => c.text)).toContain(a.opener!.word);
  expect(gap.choices.every((c) => c.kind === 'gap_word' && c.translation === null)).toBe(true);
  const right = await turn(l.me, { text: a.opener!.word!, tab: true });
  expect(right.messages[0]!.text).toContain('Right! ✅');
  expect(right).not.toHaveProperty('review');
  expect(kindsOf(right.choices)).toEqual(['gap', 'quiz']);
  expect(await stageOf(a.opener!.cardId!)).toBe(before);
  expect(seen).toHaveLength(0); // no model was called
  // A wrong word.
  await turn(l.me, { text: 'Fill the gap', tab: true });
  const wrongWord = (await json<Chat>(l.me('/v1/kai/chat'))).choices.find((c) => c.text !== a.opener!.word)!.text;
  expect((await turn(l.me, { text: wrongWord, tab: true })).messages[0]!.text).toContain('Not quite');
}, 90_000);

test('a counted turn says its number after the note (for the app\'s events); a turn that is not counted has none', async () => {
  const l = await learner();
  await opener(l.me);
  await openTab(l.me);
  kaiChat = { answer: async () => ({ lines: [{ text: 'Trips are fun. ✈️', translation: 'x' }], options: ['About my last trip', 'One more thing'] }) };
  const numbers: unknown[] = [];
  for (const text of ['I like it', 'Tell me more', 'And then?']) numbers.push(((await turn(l.me, { text, tab: true })) as { turn?: number }).turn);
  expect(numbers).toEqual([1, 2, 3]);
  // After "Keep going" the count starts again below 1: no number until it is 1 again.
  expect(await turn(l.me, { text: 'Keep going', tab: true })).not.toHaveProperty('turn');
  // A learner with the talk rules off never gets one.
  const old = await learner({ before: true });
  await opener(old.me);
  expect(await turn(old.me, { text: 'I like it', tab: true })).not.toHaveProperty('turn');
}, 90_000);

test('a good stop: the third turn after the note closes with "Keep going" alone; a typed question is answered first; "Keep going" starts the count again', async () => {
  const l = await learner();
  await opener(l.me);
  await openTab(l.me);
  kaiChat = { answer: async (c) => (seen.push(c), { lines: [{ text: 'Trips are fun. ✈️', translation: 'x' }], options: ['About my last trip', 'One more thing'] }) };
  const one = await turn(l.me, { text: 'I like it', tab: true });
  const two = await turn(l.me, { text: 'Tell me more', tab: true });
  expect([one, two].every((t) => t.choices.length >= 2 && t.choices.length <= 3)).toBe(true);
  expect(seen.every((c) => c.tab?.talk === true && !c.tab?.close)).toBe(true);
  // Turn 3 is a question the learner typed. The model still ends with a question: its answer stays, the asking line
  // is replaced by the fixed closing line, and the one option is "Keep going".
  kaiChat = { answer: async (c) => (seen.push(c), { lines: [{ text: 'A journey is longer than a trip.', translation: 'x' }, { text: 'Do you travel a lot? ✈️', translation: 'x' }], options: ['Yes', 'No'], sentence: null }) };
  const three = await turn(l.me, { text: 'What is a journey?', tab: true });
  expect(seen.at(-1)!.tab).toMatchObject({ close: true });
  expect(three.messages.map((m) => m.text)).toEqual(['A journey is longer than a trip.', expect.stringMatching(/^(Nice work today|That’s enough for today|Good talk today)/)]);
  expect(/[?？؟]\s*$/.test(three.messages.at(-1)!.text)).toBe(false);
  expect(three.choices.map((c) => [c.text, c.kind])).toEqual([['Keep going', 'go_on']]);
  expect((await events(l.sub)).filter((e) => e.name === 'chat_closed').map((e) => e.details)).toEqual([{ turns: 3 }]);
  // A closing that asks nothing is kept as the model wrote it.
  // "Keep going": Kai goes on with 2 or 3 options, and the next closing comes 4 turns later.
  kaiChat = { answer: async (c) => (seen.push(c), { lines: [{ text: 'Here is one more thing. 🌱', translation: 'x' }] }) };
  const on = await turn(l.me, { text: 'Keep going', tab: true });
  expect(seen.at(-1)!.tab).toMatchObject({ goOn: true });
  expect(seen.at(-1)!.tab!.close).toBeUndefined();
  expect(on.choices.length).toBeGreaterThanOrEqual(2);
  const after = [];
  for (let i = 0; i < 4; i++) after.push((await turn(l.me, { text: `more ${i}`, tab: true })).choices.map((c) => c.kind));
  expect(after.slice(0, 3).every((k) => k.length >= 2 && !k.includes('go_on'))).toBe(true);
  expect(after[3]).toEqual(['go_on']);
  expect(after[3] && (await json<Chat>(l.me('/v1/kai/chat'))).choices.map((c) => c.text)).toEqual(['Keep going']);
}, 120_000);

test('a good stop: a sentence that needs a fix on turn 3 gets one more turn; a talk from a card is never closed', async () => {
  const l = await learner();
  const a = await opener(l.me);
  await openTab(l.me);
  const word = a.opener!.word!;
  await turn(l.me, { text: 'Show me an example', tab: true }); // 1
  await turn(l.me, { text: `Make a sentence with “${word}”`, tab: true }); // 2: Kai asks
  const bad = await turn(l.me, { text: 'I like tea', tab: true }); // 3: needs a fix, no closing yet
  expect(bad.review).toMatchObject({ good: false });
  expect(kindsOf(bad.choices)).toEqual(['try_again', 'better_way', 'another_word']);
  expect(bad.messages.at(-1)!.sentence).toMatchObject({ cardId: a.opener!.cardId });
  const good = await turn(l.me, { text: `I really like my ${word} today.`, tab: true }); // 4: the closing
  expect(good.review).toMatchObject({ good: true });
  expect(kindsOf(good.choices)).toEqual(['go_on']);
  expect(/[?？؟]\s*$/.test(good.messages.at(-1)!.text)).toBe(false);
  expect((await events(l.sub)).filter((e) => e.name === 'sentence_judged').map((e) => e.details.good)).toEqual([false, true]);

  // A talk that started from a card's Kai button: 5 turns, no closing, also with today's note there.
  const m = await learner();
  await opener(m.me);
  await openTab(m.me);
  const turns = [await turn(m.me, { text: 'What is this word?', tab: true, cardId: m.words[1]!.id })];
  for (let i = 0; i < 4; i++) turns.push(await turn(m.me, { text: `and ${i}?`, tab: true }));
  expect(turns.every((t) => t.choices.length >= 2 && !kindsOf(t.choices).includes('go_on'))).toBe(true);
  expect((await events(m.sub)).filter((e) => e.name === 'chat_closed')).toEqual([]);
}, 120_000);

test('next steps after a sentence: "Try again" asks again with no model; a good one offers a better way and another word; the count rule is as before', async () => {
  const l = await learner();
  const w = l.words[0]!;
  nextDay(3); // the words of day 1 are due
  kaiChat = { answer: async (c) => (seen.push(c), { lines: [{ text: `Want to try a sentence with **${w.word}**? ✍️`, translation: 'x' }], options: ['Not now', 'Show me an example'], sentence: w.word }) };
  await turn(l.me, { text: 'Hi', tab: true });
  const bad = await turn(l.me, { text: 'I like tea', tab: true });
  expect(bad.choices.map((c) => [c.text, c.kind])).toEqual([['Try again', 'try_again'], ['Show me a better way to say it', 'better_way'], ['Another word', 'another_word']]);
  seen = [];
  const again = await turn(l.me, { text: 'Try again', tab: true });
  expect(again.messages.map((m) => m.text)).toEqual([`Your turn ✍️ Write one sentence with **${w.word}**.`]);
  expect(again.messages.at(-1)!.sentence).toEqual({ cardId: w.id, word: w.word });
  expect(seen).toHaveLength(0);
  // A sentence in the learner's own script is never taken as the sentence (isSentenceTry), a good one counts once.
  const good = await turn(l.me, { text: `I use ${w.word} every day`, tab: true });
  expect(good.review).toEqual({ cardId: w.id, word: w.word, good: true, counted: true, stage: 1 });
  expect(good.choices.map((c) => c.kind ?? 'follow')).toEqual(['follow', 'better_way', 'another_word']);
  // "Another word": a sentence ask with another word of theirs, with no model call.
  const other = await turn(l.me, { text: 'Another word', tab: true });
  expect(other.messages.at(-1)!.sentence!.cardId).not.toBe(w.id);
  expect(other.messages.at(-1)!.text).toContain('Write one sentence with');
  expect(seen).toHaveLength(0);
  // A word that is not due: good, not counted.
  await db.execute(sql`update cards set due_at = ${new Date(now.getTime() + 5 * DAY).toISOString()} where id = ${other.messages.at(-1)!.sentence!.cardId}`);
  const late = await turn(l.me, { text: `I use ${other.messages.at(-1)!.sentence!.word} every day`, tab: true });
  expect(late.review).toMatchObject({ good: true, counted: false });
  expect((await events(l.sub)).filter((e) => e.name === 'sentence_judged').map((e) => e.details)).toEqual([{ good: false, counted: false }, { good: true, counted: true }, { good: true, counted: false }]);
}, 120_000);

test('KAI_TALK=false: the options and endings from before, no kinds, no closing', async () => {
  const l = await learner({ before: true });
  const a = await opener(l.me);
  await openTab(l.me);
  const c = (await json<Chat>(l.me('/v1/kai/chat'))).choices;
  expect(c.map((x) => x.text)).toEqual(['Show me an example', `Make a sentence with “${a.opener!.word}”`, 'Quiz me']);
  expect(c.every((x) => x.kind === undefined)).toBe(true);
  kaiChat = { answer: async () => ({ lines: [{ text: 'Do you play an **instrument**? 🎸', translation: 'x' }] }) };
  const turns = [];
  for (let i = 0; i < 5; i++) turns.push(await turn(l.me, { text: `hello ${i}`, tab: true }));
  expect(turns.every((t) => t.choices.length === 0)).toBe(true); // a question at the end was enough
  expect((await events(l.sub)).filter((e) => ['option_tapped', 'chat_closed', 'sentence_judged'].includes(e.name))).toEqual([]);
}, 90_000);
