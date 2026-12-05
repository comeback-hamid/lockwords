import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createUsersStore } from '../../src/db/users.js';
import { createWidgetStore } from '../../src/db/widget.js';
import { loadEnv } from '../../src/env.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// The app tells the server a widget is on the phone (POST /v1/widget/added). The widget card on Review home then stays
// closed. Without a widget, a closed card comes back once, 2 days after the first close; a second close is for good.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const DAY = 86_400_000;
const START = new Date('2026-12-05T10:00:00Z');
let now = START;
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let app: ReturnType<typeof createApp>;
let keys: Awaited<ReturnType<typeof makeTestKeys>>;

async function learner() {
  const userId = crypto.randomUUID();
  await db.execute(sql`insert into users (id, is_guest) values (${userId}, true)`);
  const headers = { Authorization: `Bearer ${await keys.token({ sub: userId })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'UTC' };
  const call: Call = (path, method = 'GET', body) => Promise.resolve(app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }));
  const cardOpen = async () => ((await (await call('/v1/review/home')).json()) as { widgetCardOpen: boolean }).widgetCardOpen;
  const close = async () => expect((await call('/v1/widget-card/close', 'POST')).status).toBe(204);
  const row = async () => {
    const r = (await db.execute(sql`select widget_added_at, widget_card_closes from users where id = ${userId}`)).rows[0] as { widget_added_at: string | null; widget_card_closes: number };
    return { widget_added_at: r.widget_added_at === null ? null : new Date(r.widget_added_at), widget_card_closes: r.widget_card_closes };
  };
  return { userId, call, cardOpen, close, row };
}
const later = (days: number) => (now = new Date(now.getTime() + days * DAY));

beforeAll(async () => {
  keys = await makeTestKeys();
  app = createApp({ keys: keys.keys, issuer: ISSUER, users: createUsersStore(db), cards: createCardsStore(db), widget: createWidgetStore(db), reviewNow: () => now });
});
afterAll(() => pool.end());

test('POST /v1/widget/added: 204; the first time is saved, a later call keeps it', async () => {
  now = START;
  const l = await learner();
  expect((await l.row()).widget_added_at).toBeNull();
  expect((await l.call('/v1/widget/added', 'POST', { kinds: ['lock'] })).status).toBe(204);
  expect((await l.row()).widget_added_at).toEqual(START);
  later(1);
  expect((await l.call('/v1/widget/added', 'POST', { kinds: ['lock', 'home'] })).status).toBe(204);
  expect((await l.row()).widget_added_at).toEqual(START);
});

test('POST /v1/widget/added: 400 for an empty list or an unknown kind; 401 without a token', async () => {
  const l = await learner();
  expect((await l.call('/v1/widget/added', 'POST', { kinds: [] })).status).toBe(400);
  expect((await l.call('/v1/widget/added', 'POST', { kinds: ['watch'] })).status).toBe(400);
  expect((await l.call('/v1/widget/added', 'POST', {})).status).toBe(400);
  expect((await app.request('/v1/widget/added', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kinds: ['home'] }) })).status).toBe(401);
  expect((await l.row()).widget_added_at).toBeNull();
});

test('the card: open at first, closed for good once a widget is added', async () => {
  now = START;
  const l = await learner();
  expect(await l.cardOpen()).toBe(true);
  await l.call('/v1/widget/added', 'POST', { kinds: ['home'] });
  expect(await l.cardOpen()).toBe(false);
  later(10);
  expect(await l.cardOpen()).toBe(false);
});

test('the card: one close hides it for 2 days, then it comes back; a second close is for good', async () => {
  now = START;
  const l = await learner();
  await l.close();
  expect((await l.row()).widget_card_closes).toBe(1);
  expect(await l.cardOpen()).toBe(false);
  later(1);
  expect(await l.cardOpen()).toBe(false);
  later(1.01);
  expect(await l.cardOpen()).toBe(true);
  await l.close();
  expect((await l.row()).widget_card_closes).toBe(2);
  later(30);
  expect(await l.cardOpen()).toBe(false);
});

test('the card: closed once, then a widget is added: it does not come back', async () => {
  now = START;
  const l = await learner();
  await l.close();
  await l.call('/v1/widget/added', 'POST', { kinds: ['lock'] });
  later(3);
  expect(await l.cardOpen()).toBe(false);
});

test('an old row closed before this change (closed_at set, no count) counts as one close', async () => {
  now = START;
  const l = await learner();
  await db.execute(sql`update users set widget_card_closed_at = ${new Date(START.getTime() - 3 * DAY)} where id = ${l.userId}`);
  expect(await l.cardOpen()).toBe(true);
  await l.close();
  expect((await l.row()).widget_card_closes).toBe(2);
  later(5);
  expect(await l.cardOpen()).toBe(false);
});
