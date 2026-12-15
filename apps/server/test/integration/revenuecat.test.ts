import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

import type { StoreAnswer } from '../../src/access/revenuecat.js';
import { accessSettings } from '../../src/access/rule.js';
import { createAccessStore } from '../../src/access/store.js';
import { createApp } from '../../src/app.js';
import { createDb } from '../../src/db/client.js';
import { createUsersStore } from '../../src/db/users.js';
import { loadEnv } from '../../src/env.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// paywall-v3, server part: the server learns about Pro from RevenueCat only (webhook, and a read after a purchase).
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const access = createAccessStore(db);
const SECRET = 'a-test-webhook-secret-of-ours';
const NOTHING: StoreAnswer = { proUntil: null, trial: false, hadTrial: false };
const TRIAL: StoreAnswer = { proUntil: new Date('2026-12-22T10:00:00Z'), trial: true, hadTrial: true };
let t: Awaited<ReturnType<typeof makeTestKeys>>;
let now = new Date('2026-12-15T10:00:00Z');
let store: Map<string, StoreAnswer>; // what RevenueCat knows
let reads: string[];
let down = false;

const app = (webhookSecret: string | undefined = SECRET) =>
  createApp({
    keys: t.keys, issuer: ISSUER, users: createUsersStore(db), access, accessSettings: accessSettings({ FREE_LIMITS: 'on' }), reviewNow: () => now, webhookSecret,
    storeReader: async (id) => {
      reads.push(id);
      if (down) throw new Error('revenuecat answered 503');
      return store.get(id) ?? NOTHING;
    },
  });
const hook = (event: unknown, secret: string | null = SECRET, a = app()) =>
  a.request('/webhooks/revenuecat', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(secret ? { Authorization: secret } : {}) }, body: JSON.stringify({ api_version: '1.0', event }) });
async function learner() {
  const id = crypto.randomUUID();
  await db.execute(sql`insert into users (id, is_guest) values (${id}, true)`);
  const headers = { Authorization: `Bearer ${await t.token({ sub: id })}`, 'X-Time-Zone': 'Europe/London' };
  const ask = async (path = '/v1/access', method = 'GET') => (await app().request(`${path}?platform=ios`, { method, headers })).json();
  return { id, ask };
}

beforeAll(async () => void (t = await makeTestKeys()));
beforeEach(() => {
  store = new Map();
  reads = [];
  down = false;
  now = new Date('2026-12-15T10:00:00Z');
});
afterAll(() => pool.end());

test('a webhook with the secret: the learner is read from RevenueCat and becomes trial', async () => {
  const l = await learner();
  expect(await l.ask()).toMatchObject({ plan: 'free', limited: true, trialAvailable: true });
  store.set(l.id, TRIAL);
  expect((await hook({ type: 'INITIAL_PURCHASE', app_user_id: l.id })).status).toBe(200);
  expect(await l.ask()).toMatchObject({ plan: 'trial', limited: false, trialAvailable: false });
});
test('the event’s own words give nothing: RevenueCat says nothing was bought', async () => {
  const l = await learner();
  await hook({ type: 'INITIAL_PURCHASE', app_user_id: l.id, entitlement_ids: ['pro'], expiration_at_ms: Date.now() + 1e10 });
  expect(await l.ask()).toMatchObject({ plan: 'free' });
});
test('a wrong, missing or unset secret: 401, and nothing is read', async () => {
  const l = await learner();
  store.set(l.id, TRIAL);
  expect((await hook({ app_user_id: l.id }, 'wrong')).status).toBe(401);
  expect((await hook({ app_user_id: l.id }, null)).status).toBe(401);
  const none = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), access });
  expect((await hook({ app_user_id: l.id }, SECRET, none)).status).toBe(401);
  expect(reads).toEqual([]);
});
test('a transfer: Pro leaves the old learner and comes to the new one', async () => {
  const [a, b] = [await learner(), await learner()];
  store.set(a.id, TRIAL);
  await hook({ app_user_id: a.id });
  store.set(a.id, NOTHING);
  store.set(b.id, TRIAL);
  await hook({ type: 'TRANSFER', transferred_from: [a.id], transferred_to: [b.id] });
  expect(await a.ask()).toMatchObject({ plan: 'free', trialAvailable: false }); // the free week stays used
  expect(await b.ask()).toMatchObject({ plan: 'trial' });
});
test('an unknown learner (a deleted account) is fine: 200, no row', async () => {
  expect((await hook({ app_user_id: crypto.randomUUID() })).status).toBe(200);
  expect(reads).toEqual([]);
});
test('RevenueCat is down: the webhook answers 500 (it is sent again) and the kept plan stays', async () => {
  const l = await learner();
  store.set(l.id, TRIAL);
  await hook({ app_user_id: l.id });
  down = true;
  expect((await hook({ type: 'RENEWAL', app_user_id: l.id })).status).toBe(500);
  expect(await l.ask()).toMatchObject({ plan: 'trial' });
});
test('a body that is not an event: 400', async () => {
  expect((await hook(undefined)).status).toBe(400);
});
test('after a purchase the app asks for a fresh read; RevenueCat down keeps the answer we have', async () => {
  const l = await learner();
  store.set(l.id, TRIAL);
  expect(await l.ask('/v1/access/refresh', 'POST')).toMatchObject({ plan: 'trial', limited: false });
  down = true;
  expect(await l.ask('/v1/access/refresh', 'POST')).toMatchObject({ plan: 'trial' });
});
test('a normal read asks RevenueCat only when the paid time is over: a missed renewal is found', async () => {
  const l = await learner();
  store.set(l.id, TRIAL);
  await l.ask('/v1/access/refresh', 'POST');
  reads = [];
  await l.ask();
  expect(reads).toEqual([]);
  now = new Date('2030-12-22T11:00:00Z');
  await access.setStoreAccess(l.id, { proUntil: new Date('2030-12-22T10:00:00Z'), trial: true });
  store.set(l.id, { proUntil: new Date('2031-12-22T10:00:00Z'), trial: false, hadTrial: true });
  expect(await l.ask()).toMatchObject({ plan: 'pro' });
  expect(reads).toEqual([l.id]);
});
test('a tester flagged free who buys becomes Pro; a tester who buys nothing stays limited', async () => {
  const l = await learner();
  await access.setTestPlan(l.id, 'free');
  expect(await l.ask('/v1/access/refresh', 'POST')).toMatchObject({ plan: 'free', limited: true });
  store.set(l.id, TRIAL);
  expect(await l.ask('/v1/access/refresh', 'POST')).toMatchObject({ plan: 'trial', limited: false });
});
