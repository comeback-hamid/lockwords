import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createDecksStore } from '../../src/db/decks.js';
import { createKaiStore } from '../../src/db/kai.js';
import { createPicturesStore } from '../../src/db/pictures.js';
import { createLearnerPlanStore } from '../../src/db/plan.js';
import { createPlanChangeStore } from '../../src/db/plan-changes.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { createRandomWordsStore } from '../../src/decks/random-words.js';
import { loadEnv } from '../../src/env.js';
import { createPlanChanges, inlinePlanChangeJobs, type PlanChangeDeps } from '../../src/kai/plan-change.js';
import { fixturePlanChanger, type PlanChanger } from '../../src/llm/change-plan.js';
import { fixtureSheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureDeckMaker } from '../../src/llm/fixture.js';
import { fixtureKaiChat, type KaiChat, type KaiContext } from '../../src/llm/kai-chat.js';
import { fixtureQuickCheckMaker } from '../../src/llm/quick-checks.js';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { fixtureContentMaker } from '../../src/plan/card-content.js';
import { inlinePlanJobs } from '../../src/plan/jobs.js';
import { readTemplates } from '../../src/plan/template.js';
import { makeTemplate } from '../fixtures/plan.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Stream H on the real database: Kai changes the plan, says what changed, and the chat's other jobs still work.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const dir = mkdtempSync(`${tmpdir()}/lw-kai-plan-`);
const template = makeTemplate('en-a2-b1', 6, 20);
template.decks[3]!.title = 'Travel problems';
writeFileSync(`${dir}/en-a2-b1.json`, JSON.stringify(template));

let changer: PlanChanger = fixturePlanChanger;
const kaiChat: KaiChat = fixtureKaiChat;
const seen: KaiContext[] = [];
let now = new Date('2026-12-02T10:00:00Z');
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let signIn: (sub: string) => Promise<Call>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const plan = createLearnerPlanStore(db);
  const pictures = createPicturesStore(db);
  const planJobs = inlinePlanJobs({ plan, pictures, sheetMaker: fixtureSheetMaker(), templates: readTemplates(dir), checkMaker: fixtureQuickCheckMaker, tailor: fixturePlanTailor, contentMaker: fixtureContentMaker });
  const changeDeps: PlanChangeDeps = { changes: createPlanChangeStore(db, () => now), plan, changer: { change: (i) => changer.change(i) }, planJobs };
  const app = createApp({
    keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), decks: createDecksStore(db), cards: createCardsStore(db), pictures, deckMaker: fixtureDeckMaker,
    learnerPlan: plan, planJobs, kai: createKaiStore(db, () => now), randomWords: createRandomWordsStore(db), kaiNow: () => now,
    kaiChat: { answer: (c) => (seen.push(c), kaiChat.answer(c)) },
    planChanges: createPlanChanges(changeDeps, inlinePlanChangeJobs(changeDeps)),
  });
  signIn = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json' };
    return async (path, method = 'GET', body) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(() => pool.end());

type PlanDeck = { id: string; position: number; title: string; kind: string; wordCount: number; state: string; started: boolean };
type Plan = { deckCount: number; decks: PlanDeck[] };
type Choice = { text: string; translation: string | null; action: string | null };
type Card = { state: string; added: string[]; harder: number; changed: number; removed: string[] };
type Message = { id: string; from: string; text: string; decks?: { id: string }[]; planChange?: { id: string; state: string; told: boolean }; planChanged?: Card; word?: { addTo: string; addToLabel?: string } };
type Turn = { userMessage: Message | null; messages: Message[]; options: string[]; choices: Choice[]; action: string | null };
type Chat = { messages: Message[]; options: string[]; choices: Choice[]; menu: Choice[]; translationOn: boolean };
type Deck = { cards: { id: string; word: string }[] };
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };

// A learner with a ready plan of 6 template decks (no personal first deck), whose first deck is started.
async function learner(start = true) {
  const sub = crypto.randomUUID();
  const me = await signIn(sub);
  expect((await me('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await me('/v1/plan', 'POST')).status).toBe(202);
  const plan = await json<Plan>(me('/v1/plan'));
  if (start) {
    const first = await json<Deck>(me(`/v1/decks/${plan.decks[0]!.id}`));
    expect((await me(`/v1/cards/${first.cards[0]!.id}/swipe`, 'POST', { direction: 'got_it' })).status).toBe(200);
  }
  const say = (text: string) => json<Turn>(me('/v1/kai/chat/turns', 'POST', { text }));
  const words = async (deckId: string) => (await json<Deck>(me(`/v1/decks/${deckId}`))).cards.map((c) => c.word);
  return { sub, me, say, words, plan: await json<Plan>(me('/v1/plan')) };
}

test('the chat opens with four options, each with its text in the learner’s language; reading gives them as the menu', async () => {
  const { me } = await learner();
  const open = await json<Turn>(me('/v1/kai/chat/turns', 'POST', { open: true }));
  expect(open.messages).toHaveLength(3);
  expect(open.choices).toEqual([
    { text: 'Cambiar mi plan', translation: 'Change my plan', action: null },
    { text: 'Hacer mi propio mazo', translation: 'Make my own deck', action: null },
    { text: 'Añadir una palabra', translation: 'Add a word', action: null },
    { text: 'Hacer una pregunta', translation: 'Ask a question', action: null },
  ]);
  expect(open.options).toEqual(open.choices.map((c) => c.text));
  const chat = await json<Chat>(me('/v1/kai/chat'));
  expect(chat.choices).toEqual(open.choices);
  expect(chat.menu).toEqual(open.choices);
  // Kai asks one question when the learner did not say what to change; no change starts.
  const how = await json<Turn>(me('/v1/kai/chat/turns', 'POST', { text: 'Cambiar mi plan' }));
  expect(how.choices.map((c) => c.translation)).toEqual(['Harder', 'Easier', 'Other topics']);
  expect(how.messages.some((m) => m.planChange)).toBe(false);
  // The menu stays what the opening gave, also when the newest line has other options.
  expect((await json<Chat>(me('/v1/kai/chat'))).menu).toEqual(open.choices);
});

test('harder: only decks that are not started change; a prepared one is a skeleton again and is prepared again; Kai says what changed once', async () => {
  const { sub, me, say, words, plan } = await learner();
  expect(plan.decks.map((d) => [d.title, d.state, d.started])).toEqual([['Deck 1', 'ready', true], ['Deck 2', 'ready', false], ['Deck 3', 'ready', false], ['Travel problems', 'skeleton', false], ['Deck 5', 'skeleton', false], ['Deck 6', 'skeleton', false]]);
  const firstWords = await words(plan.decks[0]!.id);

  const turn = await say('These are too easy. Make it harder');
  expect(turn.messages).toHaveLength(1);
  expect(turn.choices).toEqual([]);
  const change = turn.messages[0]!.planChange!;
  expect(change).toMatchObject({ state: 'working', told: false });
  expect(seen.at(-1)!.plan).toEqual({ goalWords: 120, decks: 6, canChange: 5, titles: ['Deck 2', 'Deck 3', 'Travel problems', 'Deck 5', 'Deck 6'], working: false });
  // The inline job is done when the turn returns.
  expect(await json(me(`/v1/kai/plan-changes/${change.id}`))).toEqual({ id: change.id, state: 'done' });
  expect((await db.execute(sql`select request, state from plan_changes where user_id = ${sub}`)).rows).toEqual([{ request: 'These are too easy. Make it harder', state: 'done' }]);

  const after = await json<Plan>(me('/v1/plan'));
  expect(after.decks.map((d) => d.title)).toEqual(plan.decks.map((d) => d.title));
  expect(after.decks.map((d) => d.position)).toEqual([0, 1, 2, 3, 4, 5]);
  // The started deck is the same deck with the same words.
  expect(after.decks[0]).toMatchObject({ id: plan.decks[0]!.id, started: true });
  expect(await words(after.decks[0]!.id)).toEqual(firstWords);
  // Every other deck is a new skeleton: two easy words left, two harder ones came. The next two are prepared again.
  for (const [i, d] of after.decks.slice(1).entries()) {
    expect(d.id).not.toBe(plan.decks[i + 1]!.id);
    const w = await words(d.id);
    expect(w).toHaveLength(20);
    expect(w).toContain(`harder ${d.title} 1`);
    expect(w).not.toContain(`word ${i + 2}-1`);
  }
  expect(after.decks.map((d) => d.state)).toEqual(['ready', 'ready', 'ready', 'skeleton', 'skeleton', 'skeleton']);
  // No word is in the plan twice.
  const all = (await Promise.all(after.decks.map((d) => words(d.id)))).flat();
  expect(new Set(all).size).toBe(all.length);
  // The old decks are removed, not deleted.
  expect(Number((await db.execute(sql`select count(*) as n from decks where user_id = ${sub} and removed_at is not null`)).rows[0]!.n)).toBe(5);

  // Kai says what changed, with the card on its first line and the two options.
  const said = await me('/v1/kai/chat/turns', 'POST', { event: 'plan_changed', changeId: change.id });
  expect(said.status).toBe(200);
  const told = (await said.json()) as Turn;
  expect(told.messages).toHaveLength(2);
  expect(told.messages[0]!.planChanged).toEqual({ state: 'done', added: [], harder: 5, changed: 0, removed: [] });
  expect(told.messages[1]!.planChanged).toBeUndefined();
  expect(told.choices).toEqual([{ text: 'Cambiar otra cosa', translation: 'Change something else', action: null }, { text: 'Ver mi plan', translation: 'Show my plan', action: 'show_plan' }]);
  expect(seen.at(-1)!.event).toEqual({ planChanged: { state: 'done', added: [], harder: 5, changed: 0, removed: [] } });
  // Once per change.
  expect(await json(me('/v1/kai/chat/turns', 'POST', { event: 'plan_changed', changeId: change.id }))).toEqual({ userMessage: null, messages: [], options: [], choices: [], action: null });
  const chat = await json<Chat>(me('/v1/kai/chat'));
  expect(chat.messages.find((m) => m.planChange)!.planChange).toEqual({ id: change.id, state: 'done', told: true });
  expect(chat.messages.filter((m) => m.planChanged)).toHaveLength(1);
  expect(chat.choices.at(-1)!.action).toBe('show_plan');
}, 30_000); // a change and the preparing after it run inside the call: slow on a busy Mac (was the 5 s default)

test('"no travel decks, add decks about cooking": the travel deck leaves and a new deck comes first among the decks that can change', async () => {
  const { me, say, plan } = await learner();
  const turn = await say('no travel decks, add decks about cooking');
  const change = turn.messages[0]!.planChange!;
  const after = await json<Plan>(me('/v1/plan'));
  expect(after.decks.map((d) => d.title)).toEqual(['Deck 1', 'More: cooking', 'Deck 2', 'Deck 3', 'Deck 5', 'Deck 6']);
  expect(after.decks.map((d) => d.position)).toEqual([0, 1, 2, 3, 4, 5]);
  // Decks that did not change are the same decks.
  expect(after.decks.filter((d) => /^Deck/.test(d.title)).map((d) => d.id)).toEqual(plan.decks.filter((d) => /^Deck/.test(d.title)).map((d) => d.id));
  expect(after.decks[1]).toMatchObject({ kind: 'plan', wordCount: 20 });
  const told = await json<Turn>(me('/v1/kai/chat/turns', 'POST', { event: 'plan_changed', changeId: change.id }));
  expect(told.messages[0]!.planChanged).toEqual({ state: 'done', added: ['More: cooking'], harder: 0, changed: 0, removed: ['Travel problems'] });
}, 30_000); // a change and the preparing after it run inside the call: slow on a busy Mac (was the 5 s default)

test('a bad answer twice: the plan is unchanged, the change failed, and Kai says so with no card', async () => {
  const { me, say, plan } = await learner();
  let calls = 0;
  changer = { change: async () => (calls++, { remove: [1, 2, 3, 4, 5] }) };
  try {
    const change = (await say('make it harder')).messages[0]!.planChange!;
    expect(calls).toBe(2);
    expect(await json(me(`/v1/kai/plan-changes/${change.id}`))).toEqual({ id: change.id, state: 'failed' });
    expect((await json<Plan>(me('/v1/plan'))).decks.map((d) => d.id)).toEqual(plan.decks.map((d) => d.id));
    const told = await json<Turn>(me('/v1/kai/chat/turns', 'POST', { event: 'plan_changed', changeId: change.id }));
    expect(told.messages[0]!.planChanged).toEqual({ state: 'failed', added: [], harder: 0, changed: 0, removed: [] });
    expect(told.choices).toEqual([]);
  } finally {
    changer = fixturePlanChanger;
  }
}, 30_000); // a change and the preparing after it run inside the call: slow on a busy Mac (was the 5 s default)

test('the event: a change that is still running is 409, an unknown or another learner’s change is 404; one change at a time', async () => {
  const { sub, me, say } = await learner();
  const other = await learner();
  const [row] = (await db.execute(sql`insert into plan_changes (user_id, request, created_at) values (${sub}, 'x', ${now.toISOString()}) returning id`)).rows as { id: string }[];
  expect((await me('/v1/kai/chat/turns', 'POST', { event: 'plan_changed', changeId: row!.id })).status).toBe(409);
  expect((await other.me('/v1/kai/chat/turns', 'POST', { event: 'plan_changed', changeId: row!.id })).status).toBe(404);
  expect((await other.me(`/v1/kai/plan-changes/${row!.id}`)).status).toBe(404);
  expect((await me('/v1/kai/chat/turns', 'POST', { event: 'plan_changed', changeId: 'nope' })).status).toBe(404);
  expect((await me('/v1/kai/chat/turns', 'POST', { event: 'plan_changed' })).status).toBe(400);
  // While one runs, a second request starts nothing, and Kai is told one is running.
  const turn = await say('make it harder');
  expect(turn.messages.some((m) => m.planChange)).toBe(false);
  expect(seen.at(-1)!.plan!.working).toBe(true);
  // A change that never ended is over after ten minutes.
  now = new Date(now.getTime() + 11 * 60 * 1000);
  expect(await json(me(`/v1/kai/plan-changes/${row!.id}`))).toEqual({ id: row!.id, state: 'failed' });
  expect((await say('make it harder')).messages[0]!.planChange).toMatchObject({ state: 'working' });
});

test('no plan: Kai is told so and no change starts', async () => {
  const me = await signIn(crypto.randomUUID());
  await me('/v1/profile', 'PUT', profile);
  const turn = await json<Turn>(me('/v1/kai/chat/turns', 'POST', { text: 'make it harder' }));
  expect(turn.messages.some((m) => m.planChange)).toBe(false);
  expect(seen.at(-1)!.plan).toBeNull();
});

test('an own deck made in the chat goes right after the deck in use', async () => {
  const { me, say } = await learner();
  const turn = await say('Quiero un mazo sobre trabajar en una cafetería');
  const deckId = turn.messages.at(-1)!.decks![0]!.id;
  expect((await me(`/v1/decks/${deckId}/generate`, 'POST')).status).toBeLessThan(300);
  const after = await json<Plan>(me('/v1/plan'));
  expect(after.decks.map((d) => d.kind)).toEqual(['plan', 'own', 'plan', 'plan', 'plan', 'plan', 'plan']);
  expect(after.decks[1]!.id).toBe(deckId);
});

test('a single word goes to "Random words · <month>": the button and the answer carry the month name the Decks tab shows', async () => {
  const { me, say } = await learner();
  const label = `Random words · ${new Date().toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })}`; // the deck is made now, by the database's clock
  const card = (await say('How do I say takeaway?')).messages.at(-1)!;
  expect(card.word).toMatchObject({ addTo: 'Random Words 1', addToLabel: label });
  const added = await json<{ deckTitle: string; count: number }>(me(`/v1/kai/chat/messages/${card.id}/add-word`, 'POST'));
  expect(added).toMatchObject({ deckTitle: 'Random Words 1', deckLabel: label, count: 1 });
  const plan = await json<Plan>(me('/v1/plan'));
  expect(plan.decks[0]).toMatchObject({ kind: 'random', title: label });
  expect((await json<Chat>(me('/v1/kai/chat'))).messages.at(-1)!.word).toMatchObject({ addToLabel: label });
});

// Found by the full tests on 2026-12-03: the test above failed 1 time in 3. Two turns saved in the same millisecond were
// read back mixed (the order was time, then the place inside a turn), so a reopened chat could end on an older line and
// show no options. The clock of this file stands still, so every turn here has the same time.
test('turns saved in the same instant are read back in the order they were said, whole turn after whole turn', async () => {
  const { me, say } = await learner();
  const said: string[] = [];
  for (const text of ['How do I say gato?', 'These are too easy. Make it harder', 'And how do I say perro?']) {
    const turn = await say(text);
    said.push(turn.userMessage!.id, ...turn.messages.map((m) => m.id));
  }
  const change = (await json<Chat>(me('/v1/kai/chat'))).messages.find((m) => m.planChange)!.planChange!;
  const told = await json<Turn>(me('/v1/kai/chat/turns', 'POST', { event: 'plan_changed', changeId: change.id }));
  expect(told.messages).toHaveLength(2);
  said.push(...told.messages.map((m) => m.id));

  for (let i = 0; i < 5; i++) {
    const chat = await json<Chat>(me('/v1/kai/chat'));
    expect(chat.messages.map((m) => m.id)).toEqual(said);
    // The options under the chat are those of the line said last.
    expect(chat.choices.map((c) => c.action)).toEqual([null, 'show_plan']);
  }
  // Older lines, page by page: the same order, nothing twice, nothing lost.
  const paged: string[] = [];
  for (let before: string | undefined = said.at(-1); before; ) {
    const page: Chat = await json<Chat>(me(`/v1/kai/chat?before=${before}`));
    paged.unshift(...page.messages.map((m) => m.id));
    before = page.messages[0]?.id;
  }
  expect(paged).toEqual(said.slice(0, -1));
}, 30_000);
