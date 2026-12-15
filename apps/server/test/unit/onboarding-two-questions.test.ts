import { beforeAll, expect, test } from 'vitest';

import { createApp, type ProfilesStore, type UsersStore } from '../../src/app.js';
import type { ProfileView, ProfileViewStore } from '../../src/profile/store.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Two onboarding questions (Hamid, 2026-12-14; Figma O8b and O8c): how many language apps are on the phone, and would
// the learner pay. Both are optional, so an app from before them still saves its profile.
let token: string;
let keys: Awaited<ReturnType<typeof makeTestKeys>>['keys'];
const users: UsersStore = { upsert: async (id, isGuest) => ({ id, isGuest, createdAt: new Date() }) };
const profiles: ProfilesStore = { upsert: async (_id, p) => p, get: async () => null, setChat: async () => false };
beforeAll(async () => {
  const t = await makeTestKeys();
  token = await t.token();
  keys = t.keys;
});
const call = (method: string, body?: unknown, profileView?: ProfileViewStore) =>
  createApp({ keys, issuer: ISSUER, users, profiles, ...(profileView ? { profileView } : {}) }).request('/v1/profile', {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

const old = { learningLanguage: 'es', nativeLanguage: 'en', level: 'beginner', knownWords: null, cefr: null, goal: 'travel', goalOther: null, interests: [] };

test('every answer of both questions is taken', async () => {
  for (const languageApps of ['none', 'one', 'two_or_three', 'four_or_more']) {
    const res = await call('PUT', { ...old, languageApps });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ languageApps });
  }
  for (const wouldPay of ['yes', 'maybe', 'already_pays', 'no']) {
    const res = await call('PUT', { ...old, wouldPay });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ wouldPay });
  }
});

test('an older app, with neither answer, still saves its profile', async () => {
  const res = await call('PUT', old);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual(old);
});

test('an answer that is not on the list is refused', async () => {
  expect((await call('PUT', { ...old, languageApps: '7' })).status).toBe(400);
  expect((await call('PUT', { ...old, wouldPay: 'perhaps' })).status).toBe(400);
});

test('GET /v1/profile gives the answers back, and leaves them out when there are none', async () => {
  const view: ProfileView = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, appLanguage: null, name: null, occupation: null, targetDate: null, targetNote: null };
  const store = (v: ProfileView): ProfileViewStore => ({ view: async () => v, change: async () => v, words: async () => [] });
  expect(await (await call('GET', undefined, store({ ...view, languageApps: 'two_or_three', wouldPay: 'maybe' }))).json()).toMatchObject({ languageApps: 'two_or_three', wouldPay: 'maybe' });
  const none = await (await call('GET', undefined, store(view))).json();
  expect(none).not.toHaveProperty('languageApps');
  expect(none).not.toHaveProperty('wouldPay');
});
