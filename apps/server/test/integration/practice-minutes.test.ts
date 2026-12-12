import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { loadEnv } from '../../src/env.js';
import { createProfileViewStore } from '../../src/profile/store.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// b20-practice-minutes, server part: the daily minimum in minutes, the practice time of the day, the goal, and the
// streak by goal days. Old apps (no practice time sent) keep the old streak rule.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
let t: Awaited<ReturnType<typeof makeTestKeys>>;
let now = new Date('2026-12-12T10:00:00Z');
let userId: string;
let call: (path: string, method?: string, body?: unknown) => Promise<Response>;
const profile = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', knownWords: 1800, cefr: 'B1', goal: 'work', goalOther: null, interests: [] };
type Time = { day: string; seconds: number; goalSeconds: number; goalReached: boolean; streakDays: number };
const send = async (seconds: unknown) => call('/v1/review/practice-time', 'POST', { seconds });
const sent = async (seconds: number) => (await (await send(seconds)).json()) as Time;
const summary = async () => (await (await call('/v1/review/summary')).json()) as { streakDays: number; goalMinutes?: number; practiceSeconds?: number; goalReached?: boolean };
const tick = (seconds: number) => (now = new Date(now.getTime() + seconds * 1000));

async function user(withProfile = true) {
  userId = crypto.randomUUID();
  await db.execute(sql`insert into users (id, is_guest) values (${userId}, true)`);
  if (withProfile) await db.execute(sql`insert into profiles (user_id, learning_language, native_language, level, goal, interests, words_per_day) values (${userId}, 'en', 'es', 'intermediate', 'work', '{}', 15)`);
  const headers = { Authorization: `Bearer ${await t.token({ sub: userId })}`, 'Content-Type': 'application/json', 'X-Time-Zone': 'Europe/London' };
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles: createProfilesStore(db), profileView: createProfileViewStore(db), cards: createCardsStore(db), reviewNow: () => now });
  call = (path, method = 'GET', body) => Promise.resolve(app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }));
}

// A swipe row on a review day, as an old app (or any app) leaves it.
async function swipedOn(day: string) {
  const deck = crypto.randomUUID();
  await db.execute(sql`insert into decks (id, user_id, topic, title, reason, cefr, status, word_count) values (${deck}, ${userId}, 't', 'T', 'r', 'B1', 'ready', 1)`);
  const card = (await db.execute(sql`insert into cards (deck_id, position, word, translation, example, example_translation) values (${deck}, 0, 'w', 't', 'e', 'et') returning id`)).rows[0] as { id: string };
  const state = sql`'{"stage":0,"known":false,"hard":false,"dueAt":null}'::jsonb`;
  await db.execute(sql`insert into review_events (user_id, card_id, kind, review_day, before, after, created_at) values (${userId}, ${card.id}, 'got_it', ${day}, ${state}, ${state}, ${new Date(`${day}T10:00:00Z`)})`);
}
// A day the new app reached (or did not reach) the goal.
const timedDay = (day: string, seconds: number, met: boolean) =>
  db.execute(sql`insert into review_days (user_id, review_day, active_seconds, practice_at, goal_met_at) values (${userId}, ${day}, ${seconds}, ${new Date(`${day}T10:00:00Z`)}, ${met ? new Date(`${day}T10:05:00Z`) : null})`);

beforeAll(async () => {
  t = await makeTestKeys();
});
beforeEach(() => {
  now = new Date('2026-12-12T10:00:00Z');
});
afterAll(() => pool.end());

test('daily minutes: saved with the profile, read on Profile, 4 when none was saved, words a day untouched', async () => {
  await user(false);
  expect((await call('/v1/profile', 'PUT', { ...profile, dailyMinutes: 3 })).status).toBe(200);
  expect(await (await call('/v1/profile')).json()).toMatchObject({ dailyMinutes: 3, wordsPerDay: 10 });
  // An old app saves the profile again with no minutes: the minutes stay.
  expect((await call('/v1/profile', 'PUT', { ...profile, wordsPerDay: 20 })).status).toBe(200);
  expect(await (await call('/v1/profile')).json()).toMatchObject({ dailyMinutes: 3, wordsPerDay: 20 });
  await user(true); // a learner from before: 15 words a day, no minutes
  expect(await (await call('/v1/profile')).json()).toMatchObject({ dailyMinutes: 4, wordsPerDay: 15 });
});

test('daily minutes: only 2, 3 or 4', async () => {
  await user(false);
  for (const bad of [1, 5, 2.5, 0]) expect((await call('/v1/profile', 'PUT', { ...profile, dailyMinutes: bad })).status).toBe(400);
  await user(true);
  for (const bad of [1, 5, 2.5]) expect((await call('/v1/profile/daily-minutes', 'PUT', { dailyMinutes: bad })).status).toBe(400);
});

test('change the daily minutes: the whole profile comes back; words a day and the old route stay', async () => {
  await user(true);
  expect(await (await call('/v1/profile/daily-minutes', 'PUT', { dailyMinutes: 2 })).json()).toMatchObject({ dailyMinutes: 2, wordsPerDay: 15, goal: 'work' });
  expect(await (await call('/v1/profile/words-per-day', 'PUT', { wordsPerDay: 20 })).json()).toMatchObject({ dailyMinutes: 2, wordsPerDay: 20 });
  await user(false);
  expect((await call('/v1/profile/daily-minutes', 'PUT', { dailyMinutes: 3 })).status).toBe(404);
});

test('practice time: kept per review day, never down, a too-fast rise cut, the goal reached once', async () => {
  await user(true); // 4 minutes
  expect(await sent(50)).toEqual({ day: '2026-12-12', seconds: 50, goalSeconds: 240, goalReached: false, streakDays: 0 });
  tick(60);
  expect((await sent(110)).seconds).toBe(110);
  tick(5);
  expect((await sent(90)).seconds).toBe(110); // a late, older number
  tick(10);
  expect((await sent(900)).seconds).toBe(180); // at most 10 s + 60 s more than before
  tick(60);
  expect(await sent(239)).toMatchObject({ seconds: 239, goalReached: false });
  tick(30);
  expect(await sent(240)).toEqual({ day: '2026-12-12', seconds: 240, goalSeconds: 240, goalReached: true, streakDays: 1 });
  expect(await summary()).toMatchObject({ goalMinutes: 4, practiceSeconds: 240, goalReached: true, streakDays: 1 });
});

test('practice time: a bad number is 400', async () => {
  await user(true);
  for (const bad of [-1, 1.5, 86401, 'ten', null]) expect((await send(bad)).status).toBe(400);
  expect((await call('/v1/review/practice-time', 'POST', {})).status).toBe(400);
});

test('a reached day stays reached when the goal is raised; a lower goal counts from the next send', async () => {
  await user(true);
  await call('/v1/profile/daily-minutes', 'PUT', { dailyMinutes: 2 });
  for (const s of [60, 120]) {
    tick(70);
    await sent(s);
  }
  await call('/v1/profile/daily-minutes', 'PUT', { dailyMinutes: 4 });
  expect(await summary()).toMatchObject({ goalMinutes: 4, practiceSeconds: 120, goalReached: true, streakDays: 1 });

  await user(true); // 4 minutes, 180 s practiced, then lowered to 2
  for (const s of [60, 120, 180]) {
    tick(70);
    await sent(s);
  }
  expect((await summary()).goalReached).toBe(false);
  await call('/v1/profile/daily-minutes', 'PUT', { dailyMinutes: 2 });
  tick(5);
  expect(await sent(181)).toMatchObject({ goalSeconds: 120, goalReached: true });
});

test('streak: goal days count; a timed day without the goal does not; days with no time count by a swipe', async () => {
  await user(true);
  await swipedOn('2026-12-07'); // before the update: swipe days
  await swipedOn('2026-12-08');
  await timedDay('2026-12-09', 300, true);
  await timedDay('2026-12-10', 240, true);
  await swipedOn('2026-12-11');
  await timedDay('2026-12-11', 245, true);
  expect((await summary()).streakDays).toBe(5); // today nothing yet: up to yesterday
  await swipedOn('2026-12-12');
  await timedDay('2026-12-12', 120, false); // practiced 2 of 4 minutes today
  expect(await summary()).toMatchObject({ streakDays: 5, practiceSeconds: 120, goalReached: false });
});

test('streak: a timed day that missed the goal breaks it', async () => {
  await user(true);
  await timedDay('2026-12-09', 240, true);
  await swipedOn('2026-12-10');
  await timedDay('2026-12-10', 100, false);
  await timedDay('2026-12-11', 240, true);
  expect((await summary()).streakDays).toBe(1);
});

test('an old app: swipes and no practice time keep the old streak', async () => {
  await user(true);
  await swipedOn('2026-12-11');
  await swipedOn('2026-12-12');
  expect(await summary()).toMatchObject({ streakDays: 2, goalMinutes: 4, practiceSeconds: 0, goalReached: false });
});

test('practice time is the caller’s own', async () => {
  await user(true);
  await sent(40);
  const mine = userId;
  await user(true);
  expect((await summary()).practiceSeconds).toBe(0);
  expect(mine).not.toBe(userId);
});
