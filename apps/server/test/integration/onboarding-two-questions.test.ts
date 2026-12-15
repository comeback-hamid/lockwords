import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createDb } from '../../src/db/client.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { loadEnv } from '../../src/env.js';
import { createProfileViewStore } from '../../src/profile/store.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
let t: Awaited<ReturnType<typeof makeTestKeys>>;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  await migrate(db, { migrationsFolder: new URL('../../drizzle', import.meta.url).pathname });
  t = await makeTestKeys();
  app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), profileView: createProfileViewStore(db) });
});
afterAll(() => pool.end());

const old = { learningLanguage: 'es', nativeLanguage: 'en', level: 'beginner', knownWords: null, cefr: null, goal: 'travel', goalOther: null, interests: [] };

test('the two answers are saved with the profile, and an older app that saves again does not remove them', async () => {
  const sub = crypto.randomUUID();
  const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json' };
  const put = (b: unknown) => app.request('/v1/profile', { method: 'PUT', headers, body: JSON.stringify(b) });
  const row = async () => (await db.execute(sql`select language_apps, would_pay, level from profiles where user_id = ${sub}`)).rows;

  expect((await put(old)).status).toBe(200);
  expect(await row()).toEqual([{ language_apps: null, would_pay: null, level: 'beginner' }]);

  const saved = await put({ ...old, languageApps: 'four_or_more', wouldPay: 'already_pays' });
  expect(await saved.json()).toMatchObject({ languageApps: 'four_or_more', wouldPay: 'already_pays' });

  expect((await put({ ...old, level: 'advanced' })).status).toBe(200);
  expect(await row()).toEqual([{ language_apps: 'four_or_more', would_pay: 'already_pays', level: 'advanced' }]);
  expect(await (await app.request('/v1/profile', { headers })).json()).toMatchObject({ languageApps: 'four_or_more', wouldPay: 'already_pays' });
});
