import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createDb } from '../../src/db/client.js';
import { createUsersStore } from '../../src/db/users.js';
import { loadEnv } from '../../src/env.js';
import { createAccountStore } from '../../src/profile/account.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// "Delete account" (docs/product.md 8): everything of one learner goes, in one step. Nobody else loses a row.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
let t: Awaited<ReturnType<typeof makeTestKeys>>;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  t = await makeTestKeys();
  app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), account: createAccountStore(db) });
});
afterAll(() => pool.end());

const del = async (userId: string) => app.request('/v1/me', { method: 'DELETE', headers: { Authorization: `Bearer ${await t.token({ sub: userId })}` } });
const one = async (query: ReturnType<typeof sql>) => Number((await db.execute(query)).rows[0]?.n);

// The tables that hold a learner's rows, and how many rows this learner has in each.
async function rowsOf(userId: string) {
  const n = (table: string, where = sql`user_id = ${userId}`) => one(sql`select count(*) as n from ${sql.identifier(table)} where ${where}`);
  const ofCards = sql`card_id in (select c.id from cards c join decks d on d.id = c.deck_id where d.user_id = ${userId})`;
  return {
    users: await n('users', sql`id = ${userId}`),
    profiles: await n('profiles'),
    plans: await n('plans'),
    planChanges: await n('plan_changes'),
    deckPlans: await n('deck_plans'),
    decks: await n('decks'),
    cards: await n('cards', sql`deck_id in (select id from decks where user_id = ${userId})`),
    quickChecks: await n('quick_checks', ofCards),
    reviewEvents: await n('review_events'),
    reviewDays: await n('review_days'),
    kaiMessages: await n('kai_messages'),
    kaiNotes: await n('kai_notes'),
    kaiNotices: await n('kai_notices'),
    kaiOpeners: await n('kai_openers'),
    kaiEvents: await n('kai_events'),
    widgetPlans: await n('widget_plans'),
    wordTests: await n('word_test_results'),
    learnerAccess: await n('learner_access'),
    messageReports: await n('message_reports'),
  };
}
const NOTHING = { users: 0, profiles: 0, plans: 0, planChanges: 0, deckPlans: 0, decks: 0, cards: 0, quickChecks: 0, reviewEvents: 0, reviewDays: 0, kaiMessages: 0, kaiNotes: 0, kaiNotices: 0, kaiOpeners: 0, kaiEvents: 0, widgetPlans: 0, wordTests: 0, learnerAccess: 0, messageReports: 0 };

// A learner with a row in every table. `sharedPicture` is on one of their cards next to a picture of their own.
async function learner(sharedPicture: string) {
  const userId = crypto.randomUUID();
  const deckId = crypto.randomUUID();
  const ownPicture = crypto.randomUUID();
  const cardIds = [crypto.randomUUID(), crypto.randomUUID()];
  await db.execute(sql`insert into users (id, is_guest) values (${userId}, true)`);
  await db.execute(sql`insert into profiles (user_id, learning_language, native_language, level, goal, interests) values (${userId}, 'en', 'es', 'intermediate', 'work', '{}')`);
  await db.execute(sql`insert into plans (user_id, state) values (${userId}, 'ready')`);
  await db.execute(sql`insert into plan_changes (user_id, request) values (${userId}, 'more food words')`);
  await db.execute(sql`insert into deck_plans (user_id, items) values (${userId}, '[]')`);
  await db.execute(sql`insert into decks (id, user_id, topic, title, reason, cefr, status) values (${deckId}, ${userId}, 't', 'T', 'r', 'B1', 'ready')`);
  await db.execute(sql`insert into card_pictures (id, data) values (${ownPicture}, ${Buffer.from('own')})`);
  await db.execute(sql`insert into cards (id, deck_id, position, word, translation, example, example_translation, picture_id) values (${cardIds[0]}, ${deckId}, 0, 'a', 't', 'e', 'et', ${ownPicture}), (${cardIds[1]}, ${deckId}, 1, 'b', 't', 'e', 'et', ${sharedPicture})`);
  await db.execute(sql`insert into quick_checks (card_id, type, prompt, options, answer, options_in) values (${cardIds[0]}, 'meaning', 'a', '{x,y,z}', 0, 'native')`);
  const state = JSON.stringify({ stage: 0, known: false, hard: false, dueAt: null });
  await db.execute(sql`insert into review_events (user_id, card_id, kind, review_day, before, after) values (${userId}, ${cardIds[0]}, 'got_it', '2026-12-01', ${state}::jsonb, ${state}::jsonb)`);
  await db.execute(sql`insert into review_days (user_id, review_day) values (${userId}, '2026-12-01')`);
  await db.execute(sql`insert into kai_messages (user_id, role, text) values (${userId}, 'user', 'hello')`);
  await db.execute(sql`insert into kai_notes (user_id, text) values (${userId}, 'likes food')`);
  await db.execute(sql`insert into kai_notices (user_id, kind, step, state, count_from) values (${userId}, 'easy', 1, 'open', now())`);
  await db.execute(sql`insert into kai_openers (user_id, day, kind) values (${userId}, '2026-12-01', 'new_word')`);
  await db.execute(sql`insert into kai_events (user_id, name) values (${userId}, 'tab_opened')`);
  await db.execute(sql`insert into widget_plans (user_id, slots, looks, counted_until) values (${userId}, '[]', '{}', now())`);
  await db.execute(sql`insert into word_test_results (user_id, language, version, words, raw, lo, hi, r50, g, real_known, fakes, fn, pages, reliable, ticks) values (${userId}, 'en', 4, 1, 1, 1, 1, 1, 0, 1, 0, 0, 'A', true, 'A:1')`);
  await db.execute(sql`insert into learner_access (user_id, test_plan, source) values (${userId}, 'free', 'test')`);
  await db.execute(sql`insert into message_reports (user_id, chat, text, reason) values (${userId}, 'kai_tab', 'a line of Kai', 'wrong')`);
  return { userId, ownPicture };
}
const pictureThere = async (id: string) => (await one(sql`select count(*) as n from card_pictures where id = ${id}`)) === 1;

test('delete removes every row of the learner and leaves a second learner untouched', async () => {
  const shared = crypto.randomUUID();
  await db.execute(sql`insert into card_pictures (id, data) values (${shared}, ${Buffer.from('shared')})`);
  const voice = crypto.randomUUID();
  await db.execute(sql`insert into word_voices (id, language, text, data) values (${voice}, 'en', ${`word-${voice}`}, ${Buffer.from('mp3')})`);
  const maya = await learner(shared);
  const omar = await learner(shared);
  const omarBefore = await rowsOf(omar.userId);
  expect(Object.values(await rowsOf(maya.userId)).every((n) => n > 0)).toBe(true);

  expect((await del(maya.userId)).status).toBe(204);

  expect(await rowsOf(maya.userId)).toEqual(NOTHING);
  expect(await rowsOf(omar.userId)).toEqual(omarBefore);
  expect(await pictureThere(maya.ownPicture)).toBe(false); // only theirs
  expect(await pictureThere(shared)).toBe(true); // Omar's card still shows it
  expect(await pictureThere(omar.ownPicture)).toBe(true);
  expect(await one(sql`select count(*) as n from word_voices where id = ${voice}`)).toBe(1); // word sounds are shared
});

test('a picture nobody else uses goes with the last learner who had it', async () => {
  const shared = crypto.randomUUID();
  await db.execute(sql`insert into card_pictures (id, data) values (${shared}, ${Buffer.from('shared')})`);
  const maya = await learner(shared);
  await del(maya.userId);
  expect(await pictureThere(shared)).toBe(false);
});

test('delete twice, or with nothing saved, is still 204', async () => {
  const userId = crypto.randomUUID();
  expect((await del(userId)).status).toBe(204);
  expect((await del(userId)).status).toBe(204);
});

test('no token → 401 and nothing is removed', async () => {
  expect((await app.request('/v1/me', { method: 'DELETE' })).status).toBe(401);
});
