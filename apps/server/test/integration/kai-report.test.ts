import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createDb } from '../../src/db/client.js';
import { createUsersStore } from '../../src/db/users.js';
import { loadEnv } from '../../src/env.js';
import { showReportFlag } from '../../src/reports/routes.js';
import { createReportStore } from '../../src/reports/store.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// A learner reports a message of Kai from the app (Android; Google Play's rule). openspec: android-report-message.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const NOW = new Date('2026-12-15T10:00:00Z');
const REPORT = { chat: 'kai_tab', text: 'A **deadline** is the last day.', translation: 'Un plazo es el último día.', reason: 'wrong' };
let now = NOW;
let keys: Awaited<ReturnType<typeof makeTestKeys>>;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  keys = await makeTestKeys();
  app = createApp({ keys: keys.keys, issuer: ISSUER, users: createUsersStore(db), reports: createReportStore(db), reviewNow: () => now });
});
afterAll(() => pool.end());

async function learner() {
  const userId = crypto.randomUUID();
  await db.execute(sql`insert into users (id, is_guest) values (${userId}, true)`);
  const headers = { Authorization: `Bearer ${await keys.token({ sub: userId })}`, 'Content-Type': 'application/json' };
  const send = async (body: unknown) => (await app.request('/v1/kai/report', { method: 'POST', headers, body: JSON.stringify(body) })).status;
  const rows = async () => (await db.execute(sql`select chat, text, translation, reason, created_at from message_reports where user_id = ${userId} order by created_at`)).rows;
  return { userId, send, rows };
}

test('a report is saved with the learner, the chat, the text, the reason and the time', async () => {
  now = NOW;
  const l = await learner();
  expect(await l.send(REPORT)).toBe(204);
  const [row, ...more] = await l.rows();
  expect(more).toEqual([]);
  expect(row).toMatchObject(REPORT);
  expect(new Date(String(row!.created_at))).toEqual(NOW);
});

test('every chat and every reason is taken; the translation can be left out', async () => {
  now = NOW;
  const l = await learner();
  for (const chat of ['onboarding', 'kai_tab', 'make_sentence']) expect(await l.send({ chat, text: 'Hi', reason: 'other' })).toBe(204);
  for (const reason of ['offensive', 'sexual', 'wrong', 'other']) expect(await l.send({ chat: 'kai_tab', text: 'Hi', reason })).toBe(204);
  expect(await l.rows()).toHaveLength(7);
  expect((await l.rows())[0]!.translation).toBeNull();
});

test('400 and nothing saved: an unknown reason or chat, an empty or too long text, no reason', async () => {
  const l = await learner();
  for (const bad of [{ reason: 'boring' }, { chat: 'email' }, { text: '' }, { text: '   ' }, { text: 'a'.repeat(4001) }, { reason: undefined }]) expect(await l.send({ ...REPORT, ...bad })).toBe(400);
  expect(await l.rows()).toEqual([]);
});

test('401 without a token', async () => {
  expect((await app.request('/v1/kai/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(REPORT) })).status).toBe(401);
});

test('50 reports in 24 hours, then 429; a day later it works again; another learner is not stopped', async () => {
  now = NOW;
  const l = await learner();
  for (let i = 0; i < 50; i++) expect(await l.send(REPORT)).toBe(204);
  expect(await l.send(REPORT)).toBe(429);
  expect(await l.rows()).toHaveLength(50);
  expect(await (await learner()).send(REPORT)).toBe(204);
  now = new Date(NOW.getTime() + 86_400_000 + 1);
  expect(await l.send(REPORT)).toBe(204);
});

test('the newest reports can be read by us, newest first', async () => {
  const l = await learner();
  now = NOW;
  await l.send({ ...REPORT, text: 'first' });
  now = new Date(NOW.getTime() + 1000);
  await l.send({ ...REPORT, text: 'second' });
  const read = (await createReportStore(db).since(NOW)).filter((r) => r.userId === l.userId);
  expect(read.map((r) => r.text)).toEqual(['second', 'first']);
});

// REPORT_FLAG (Hamid, 2026-12-15): hides the flag in the app's top bar with no new app. Reporting itself always works.
test('the flag shows unless the setting says off; a report is saved either way', async () => {
  now = NOW;
  const l = await learner();
  const headers = { Authorization: `Bearer ${await keys.token({ sub: l.userId })}`, 'Content-Type': 'application/json' };
  for (const [setting, show] of [[undefined, true], ['', true], ['on', true], ['maybe', true], ['off', false], [' OFF ', false]] as const) {
    const a = createApp({ keys: keys.keys, issuer: ISSUER, users: createUsersStore(db), reports: createReportStore(db), reviewNow: () => now, showReportFlag: showReportFlag(setting) });
    const res = await a.request('/v1/kai/report-flag', { headers });
    expect([res.status, await res.json()]).toEqual([200, { show }]);
    expect((await a.request('/v1/kai/report', { method: 'POST', headers, body: JSON.stringify(REPORT) })).status).toBe(204);
  }
  expect((await app.request('/v1/kai/report-flag')).status).toBe(401);
});
