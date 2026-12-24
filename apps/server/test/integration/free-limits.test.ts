import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createAccessStore } from '../../src/access/store.js';
import { accessSettings } from '../../src/access/rule.js';
import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createUsersStore } from '../../src/db/users.js';
import { loadEnv } from '../../src/env.js';
import { createAccountStore } from '../../src/profile/account.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// free-limits, server part (openspec/changes/free-limits): who is limited, the day's session minutes, old apps.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
let t: Awaited<ReturnType<typeof makeTestKeys>>;
let now = new Date('2026-12-14T10:00:00Z');
const access = createAccessStore(db);

async function learner(settings: Record<string, string>) {
  const userId = crypto.randomUUID();
  await db.execute(sql`insert into users (id, is_guest) values (${userId}, true)`);
  await db.execute(sql`insert into profiles (user_id, learning_language, native_language, level, goal, interests, words_per_day, daily_minutes) values (${userId}, 'en', 'es', 'intermediate', 'work', '{}', 15, 2)`);
  const headers = { Authorization: `Bearer ${await t.token({ sub: userId })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'Europe/London' };
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), cards: createCardsStore(db), account: createAccountStore(db), access, accessSettings: accessSettings(settings), reviewNow: () => now });
  const call = async (path: string, method = 'GET', body?: unknown) => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const session = async (minutes: number, first: boolean, platform = 'ios') => (await (await call('/v1/review/practice-session', 'POST', { minutes, first, platform })).json()) as { allowed: boolean; usedMinutes: number; leftMinutes: number | null };
  return { userId, call, session };
}

beforeAll(async () => {
  t = await makeTestKeys();
});
afterAll(() => pool.end());

test('off (the default): a flagged learner is not limited', async () => {
  const l = await learner({});
  await access.setTestPlan(l.userId, 'free');
  const res = await l.call('/v1/access?platform=ios');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ plan: 'free', limited: false, limits: { practiceMinutesPerDay: null, widget: true }, usedMinutesToday: 0, trialAvailable: true });
});

test('test mode: a learner flagged free on iOS is limited; with no flag, or on the web, not', async () => {
  const l = await learner({ FREE_LIMITS: 'test' });
  expect(await (await l.call('/v1/access?platform=ios')).json()).toMatchObject({ limited: false });
  await access.setTestPlan(l.userId, 'free');
  expect(await (await l.call('/v1/access?platform=ios')).json()).toMatchObject({ plan: 'free', limited: true, limits: { practiceMinutesPerDay: 4, widget: true } });
  expect(await (await l.call('/v1/access?platform=web')).json()).toMatchObject({ limited: false });
  expect(await (await l.call('/v1/access')).json()).toMatchObject({ limited: false }); // an app that says nothing
  await access.setTestPlan(l.userId, 'pro');
  expect(await (await l.call('/v1/access/refresh?platform=ios', 'POST')).json()).toMatchObject({ plan: 'pro', limited: false });
  await access.setTestPlan(l.userId, null);
  expect(await (await l.call('/v1/access?platform=ios')).json()).toMatchObject({ plan: 'free', limited: false });
});

test('the store entitlement: Pro and trial are never limited', async () => {
  const l = await learner({ FREE_LIMITS: 'on' });
  expect(await (await l.call('/v1/access?platform=ios')).json()).toMatchObject({ plan: 'free', limited: true });
  await access.setStoreAccess(l.userId, { proUntil: new Date('2026-12-21T10:00:00Z'), trial: true });
  expect(await (await l.call('/v1/access?platform=ios')).json()).toMatchObject({ plan: 'trial', limited: false, trialAvailable: false });
  await access.setStoreAccess(l.userId, { proUntil: new Date('2027-12-21T10:00:00Z'), trial: false });
  expect(await (await l.call('/v1/access?platform=ios')).json()).toMatchObject({ plan: 'pro', limited: false });
});

test('sessions: 2 then 2 fits; then nothing more; the summary and access know it', async () => {
  const l = await learner({ FREE_LIMITS: 'on' });
  expect(await l.session(2, true)).toEqual({ allowed: true, usedMinutes: 2, leftMinutes: 2 });
  expect(await l.session(2, false)).toEqual({ allowed: true, usedMinutes: 4, leftMinutes: 0 });
  expect(await l.session(2, false)).toEqual({ allowed: false, usedMinutes: 4, leftMinutes: 0 });
  expect(await (await l.call('/v1/access?platform=ios')).json()).toMatchObject({ usedMinutesToday: 4 });
  expect(await (await l.call('/v1/review/summary')).json()).toMatchObject({ sessionMinutes: 4 });
});

test('sessions: 3 then 2 is refused and adds nothing', async () => {
  const l = await learner({ FREE_LIMITS: 'on' });
  await l.session(3, true);
  expect(await l.session(2, false)).toEqual({ allowed: false, usedMinutes: 3, leftMinutes: 1 });
});

test('sessions: Pro has no limit; a new review day starts at 0', async () => {
  const l = await learner({ FREE_LIMITS: 'on' });
  await access.setTestPlan(l.userId, 'pro');
  for (let i = 0; i < 3; i++) expect(await l.session(4, i === 0)).toMatchObject({ allowed: true, leftMinutes: null });
  now = new Date('2026-12-15T05:00:00Z'); // after 04:00 London: a new review day
  expect(await (await l.call('/v1/access?platform=ios')).json()).toMatchObject({ usedMinutesToday: 0 });
  now = new Date('2026-12-14T10:00:00Z');
});

test('sessions: only 2, 3, 4 or 6 minutes (6 since 2026-12-23; app versions before that send 3)', async () => {
  const l = await learner({});
  for (const minutes of [2, 3, 4, 6]) expect((await l.call('/v1/review/practice-session', 'POST', { minutes, first: false, platform: 'ios' })).status).toBe(200);
  for (const minutes of [1, 5, 2.5]) expect((await l.call('/v1/review/practice-session', 'POST', { minutes, first: true, platform: 'ios' })).status).toBe(400);
});

test('an old app: no access call, no session; the summary has no new field it must read', async () => {
  const l = await learner({ FREE_LIMITS: 'on' });
  const s = (await (await l.call('/v1/review/summary')).json()) as Record<string, unknown>;
  expect(s.sessionMinutes ?? 0).toBe(0);
});

test('Delete account removes the access row', async () => {
  const l = await learner({ FREE_LIMITS: 'on' });
  await access.setTestPlan(l.userId, 'free');
  await l.session(2, true);
  expect((await l.call('/v1/me', 'DELETE')).status).toBe(204);
  expect((await db.execute(sql`select count(*)::int as n from learner_access where user_id = ${l.userId}`)).rows[0]).toEqual({ n: 0 });
});

test('without a token: 401', async () => {
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), access });
  expect((await app.request('/v1/access')).status).toBe(401);
});
