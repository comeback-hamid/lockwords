import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createNotificationStore } from '../../src/db/notifications.js';
import { createLearnerPlanStore } from '../../src/db/plan.js';
import { createUsersStore } from '../../src/db/users.js';
import { loadEnv } from '../../src/env.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// The words of the daily notification (feedback item 121) through the real route and the real database.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const now = new Date('2026-12-09T12:00:00Z'); // an even day number: a hard word's day
const userId = crypto.randomUUID();
const other = crypto.randomUUID();
let call: (path: string, as?: string) => Promise<Response>;
type Answer = { language: string; words: { day: string; cardId: string; word: string; translation: string; kind: string }[] };
const words = async () => (await (await call('/v1/notifications/words')).json()) as Answer;

async function deck(user: string, title: string, position: number, state: 'ready' | 'skeleton', cards: { word: string; translation?: string; band?: string; set?: ReturnType<typeof sql> }[]) {
  const id = crypto.randomUUID();
  await db.execute(sql`insert into decks (id, user_id, topic, title, reason, cefr, status, plan_state, position, word_count) values (${id}, ${user}, ${title}, ${title}, 'r', 'B1', ${state === 'ready' ? 'ready' : 'proposed'}, ${state}, ${position}, ${cards.length})`);
  for (const [p, c] of cards.entries()) {
    await db.execute(sql`insert into cards (deck_id, position, word, translation, example, example_translation, band) values (${id}, ${p}, ${c.word}, ${c.translation ?? `t-${c.word}`}, 'e', 'et', ${c.band ?? 'at_level'})`);
    if (c.set) await db.execute(sql`update cards set ${c.set} where deck_id = ${id} and word = ${c.word}`);
  }
  return id;
}

beforeAll(async () => {
  const t = await makeTestKeys();
  for (const id of [userId, other]) await db.execute(sql`insert into users (id, is_guest) values (${id}, true)`);
  const tokens = { [userId]: await t.token({ sub: userId }), [other]: await t.token({ sub: other }) };
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), cards: createCardsStore(db), learnerPlan: createLearnerPlanStore(db), notifications: createNotificationStore(db), reviewNow: () => now });
  call = (path, as = userId) => Promise.resolve(app.request(path, { headers: { Authorization: `Bearer ${tokens[as]}`, 'X-Time-Zone': 'UTC' } }));
});
afterAll(() => pool.end());

test('no login: 401', async () => {
  const app = createApp();
  expect((await app.request('/v1/notifications/words')).status).toBe(401);
});

test('a learner with nothing yet: no words, texts in their own language', async () => {
  expect(await words()).toEqual({ language: 'native', words: [] });
});

test('hard words and unseen words of the deck in use and the next deck take turns, one a day', async () => {
  const planted = sql`planted_at = '2026-12-01T00:00:00Z', last_reviewed_at = '2026-12-08T00:00:00Z'`;
  await deck(userId, 'First', 1, 'ready', [
    { word: 'old-hard', set: sql`${planted}, hard = true, last_miss_at = '2026-12-05T00:00:00Z'` },
    { word: 'new-hard', set: sql`${planted}, hard = true, last_miss_at = '2026-12-08T00:00:00Z'` },
    { word: 'learned', set: planted },
    { word: 'too-easy', set: sql`known = true` },
    { word: 'removed', set: sql`removed_at = now()` },
    { word: 'unseen-easy', band: 'easy' },
    { word: 'unseen-stretch', band: 'stretch' },
  ]);
  await deck(userId, 'Second', 2, 'ready', [{ word: 'second-unseen' }, { word: 'no-meaning-yet', translation: '' }]);
  await deck(userId, 'Third', 3, 'ready', [{ word: 'too-far' }]);
  await deck(userId, 'Skeleton', 4, 'skeleton', [{ word: 'skeleton-word', translation: '' }]);
  await deck(other, 'Theirs', 1, 'ready', [{ word: 'not-mine' }, { word: 'their-hard', set: sql`${planted}, hard = true, last_miss_at = '2026-12-08T00:00:00Z'` }]);

  const out = await words();
  expect(out.words.map((w) => w.day)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
  expect(out.words.map((w) => w.kind)).toEqual(['hard', 'next', 'hard', 'next', 'next']);
  // Hard: newest miss first, and the day's number says where the walk starts. Next: stretch, then plan order.
  expect(new Set(out.words.filter((w) => w.kind === 'hard').map((w) => w.word))).toEqual(new Set(['new-hard', 'old-hard']));
  expect(new Set(out.words.filter((w) => w.kind === 'next').map((w) => w.word))).toEqual(new Set(['unseen-stretch', 'unseen-easy', 'second-unseen']));
  expect(out.words[0]).toMatchObject({ translation: `t-${out.words[0]!.word}` });
  expect(out.words.every((w) => /^[0-9a-f-]{36}$/.test(w.cardId))).toBe(true);
  expect(new Set(out.words.map((w) => w.cardId)).size).toBe(out.words.length);
});

test('each learner gets only their own words', async () => {
  expect(new Set((await (await call('/v1/notifications/words', other)).json() as Answer).words.map((w) => w.word))).toEqual(new Set(['their-hard', 'not-mine']));
});

test('the language follows the profile: own language for a beginner, the learned one above, the Profile switch wins', async () => {
  const profile = (level: string, appLanguage: string | null) =>
    db.execute(sql`insert into profiles (user_id, learning_language, native_language, level, goal, interests, app_language) values (${userId}, 'en', 'fa', ${level}, 'travel', '{}', ${appLanguage})
      on conflict (user_id) do update set level = excluded.level, app_language = excluded.app_language`);
  await profile('beginner', null);
  expect((await words()).language).toBe('native');
  await profile('intermediate', null);
  expect((await words()).language).toBe('target');
  await profile('intermediate', 'native');
  expect((await words()).language).toBe('native');
});
