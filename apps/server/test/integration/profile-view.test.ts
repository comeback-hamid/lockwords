import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createDb } from '../../src/db/client.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { loadEnv } from '../../src/env.js';
import { createProfileViewStore } from '../../src/profile/store.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// The Profile tab against the real tables (docs/v2/contract.md 6).
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
let t: Awaited<ReturnType<typeof makeTestKeys>>;
let userId: string;
let call: (path: string, method?: string, body?: unknown) => Promise<Response>;
const get = async <T>(path: string) => (await (await call(path)).json()) as T;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', knownWords: 1800, cefr: 'B1', goal: 'work', goalOther: null, interests: [], wordsPerDay: 10 };

// A deck with one card per stage given. `status`: 'proposed' = a plan deck that is not prepared yet.
async function deck(stages: number[], status = 'ready', over: { known?: number[]; removed?: number[]; deckRemoved?: boolean } = {}) {
  const id = crypto.randomUUID();
  await db.execute(sql`insert into decks (id, user_id, topic, title, reason, cefr, status, word_count, removed_at) values (${id}, ${userId}, 't', 'T', 'r', 'B1', ${status}, ${stages.length}, ${over.deckRemoved ? new Date() : null})`);
  for (const [p, stage] of stages.entries())
    await db.execute(sql`insert into cards (deck_id, position, word, translation, example, example_translation, stage, known, removed_at) values (${id}, ${p}, ${`w${p}`}, 't', 'e', 'et', ${stage}, ${over.known?.includes(p) ?? false}, ${over.removed?.includes(p) ? new Date() : null})`);
}

beforeAll(async () => {
  t = await makeTestKeys();
});
beforeEach(async () => {
  userId = crypto.randomUUID();
  await db.execute(sql`insert into users (id, is_guest) values (${userId}, true)`);
  const headers = { Authorization: `Bearer ${await t.token({ sub: userId })}`, 'Content-Type': 'application/json' };
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), profileView: createProfileViewStore(db) });
  call = (path, method = 'GET', body) => Promise.resolve(app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }));
});
afterAll(() => pool.end());

test('memory: no words → zeros and the gaps', async () => {
  expect(await get('/v1/memory')).toEqual({ byStage: [0, 0, 0, 0, 0, 0], new: 0, learning: 0, mastered: 0, gapsInDays: [3, 7, 30, 30, 90], unseen: 0, planted: [0, 0, 0, 0, 0, 0], waitsInDays: [1, 3, 7, 30, 30, 90] }); // item 107: the new waits
});

test('memory counts the words of prepared decks by stage; not removed words, "Too easy" words, removed decks or decks that are not prepared', async () => {
  await deck([0, 0, 1, 2, 2, 3, 4, 5, 5]);
  await deck([1, 5, 3], 'ready', { known: [1], removed: [2] }); // only the first word counts
  await deck([0, 0, 0], 'proposed'); // a skeleton of the plan
  await deck([4, 4], 'ready', { deckRemoved: true });
  expect(await get('/v1/memory')).toMatchObject({ byStage: [2, 2, 2, 1, 1, 2], new: 2, learning: 6, mastered: 2 });
});

test('memory is the caller’s own', async () => {
  await deck([1, 1, 1]);
  const other = crypto.randomUUID();
  await db.execute(sql`insert into users (id, is_guest) values (${other}, true)`);
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profileView: createProfileViewStore(db) });
  const res = await app.request('/v1/memory', { headers: { Authorization: `Bearer ${await t.token({ sub: other })}` } });
  expect(await res.json()).toMatchObject({ byStage: [0, 0, 0, 0, 0, 0] });
});

test('profile: 404 before onboarding; then the answers, the chat answers and the language names', async () => {
  expect((await call('/v1/profile')).status).toBe(404);
  expect((await call('/v1/profile', 'PUT', profile)).status).toBe(200);
  expect((await call('/v1/profile/chat', 'PUT', { name: 'Maya', occupation: 'designer', targetDate: '2027-01-20', targetNote: 'Be ready for my interview' })).status).toBe(200);
  expect(await get('/v1/profile')).toEqual({ learningLanguage: 'en', nativeLanguage: 'es', learningName: 'English', nativeName: 'Spanish', level: 'intermediate', cefr: 'B1', planLevel: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, dailyMinutes: 4, appLanguage: null, name: 'Maya', occupation: 'designer', targetDate: '2027-01-20', targetNote: 'Be ready for my interview' }); // planLevel: b20-level-fit
});

test('words a day and app language change one value and keep every other answer', async () => {
  await call('/v1/profile', 'PUT', profile);
  await call('/v1/profile/chat', 'PUT', { name: 'Maya' });
  expect(await (await call('/v1/profile/words-per-day', 'PUT', { wordsPerDay: 15 })).json()).toMatchObject({ wordsPerDay: 15, name: 'Maya', goal: 'work' });
  expect(await (await call('/v1/profile/app-language', 'PUT', { appLanguage: 'native' })).json()).toMatchObject({ appLanguage: 'native', wordsPerDay: 15 });
  expect((await call('/v1/profile/words-per-day', 'PUT', { wordsPerDay: 7 })).status).toBe(400);
  expect(await get('/v1/profile')).toMatchObject({ wordsPerDay: 15, appLanguage: 'native', name: 'Maya', cefr: 'B1' });
});

test('a change with no profile → 404', async () => {
  expect((await call('/v1/profile/words-per-day', 'PUT', { wordsPerDay: 5 })).status).toBe(404);
});
