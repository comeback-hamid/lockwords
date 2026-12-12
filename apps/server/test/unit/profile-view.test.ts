import { beforeAll, expect, test } from 'vitest';

import { createApp, type UsersStore } from '../../src/app.js';
import { gapsInDays, memoryOf } from '../../src/profile/memory.js';
import type { ProfileView, ProfileViewStore } from '../../src/profile/store.js';
import { applySwipe } from '../../src/review/srs.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// The Profile tab (docs/v2/contract.md 6): "Your memory" and the learner as the app shows them.
let t: Awaited<ReturnType<typeof makeTestKeys>>;
const users: UsersStore = { upsert: async (id, isGuest) => ({ id, isGuest, createdAt: new Date() }) };
const maya: ProfileView = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, appLanguage: null, name: 'Maya', occupation: 'designer', targetDate: '2027-01-20', targetNote: 'Be ready for my job interview' };
// Item 107: the store gives each word with `planted`. Here every word above stage 0 is planted and every stage 0 word is unseen.
const words = (stages: number[]) => stages.map((stage) => ({ stage, planted: stage > 0 }));
const store = (profile: ProfileView | null, stages: number[] = []): ProfileViewStore => {
  let now = profile;
  return {
    view: async () => now,
    change: async (_id, values) => (now = now ? { ...now, ...values } : null),
    words: async () => words(stages),
  };
};
const call = async (profileView: ProfileViewStore, path: string, method = 'GET', body?: unknown) =>
  createApp({ keys: t.keys, issuer: ISSUER, users, profileView }).request(path, {
    method,
    headers: { Authorization: `Bearer ${await t.token({ sub: crypto.randomUUID() })}`, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

beforeAll(async () => {
  t = await makeTestKeys();
});

test('memoryOf: one count per stage, and the three totals', () => {
  expect(memoryOf(words([0, 0, 1, 1, 1, 2, 3, 4, 5, 5]))).toEqual({ byStage: [2, 3, 1, 1, 1, 2], new: 2, learning: 6, mastered: 2, gapsInDays: [3, 7, 30, 30, 90], unseen: 2, planted: [0, 3, 1, 1, 1, 2], waitsInDays: [1, 3, 7, 30, 30, 90] });
  expect(memoryOf([])).toMatchObject({ byStage: [0, 0, 0, 0, 0, 0], new: 0, learning: 0, mastered: 0 });
});

test('a stage outside 0 to 5 is counted at the nearest end, never dropped', () => {
  expect(memoryOf(words([-1, 9])).byStage).toEqual([1, 0, 0, 0, 0, 1]);
});

test('the gaps are the swipe rule itself, not a copy of it', () => {
  // Item 107: the wait at stage 1 to 5 = what a planted word gets when it is remembered at the stage before.
  const now = new Date('2026-12-02T10:00:00Z');
  const at = (stage: number) => ({ stage, known: false, hard: false, dueAt: null, plantedAt: now });
  expect(gapsInDays()).toEqual([0, 1, 2, 3, 4].map((s) => applySwipe(at(s), 'got_it', now).backInDays));
});

test('GET /v1/memory counts the words the store gives', async () => {
  const res = await call(store(maya, [0, 1, 5]), '/v1/memory');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ byStage: [1, 1, 0, 0, 0, 1], new: 1, learning: 1, mastered: 1, gapsInDays: [3, 7, 30, 30, 90], unseen: 1, planted: [0, 1, 0, 0, 0, 1], waitsInDays: [1, 3, 7, 30, 30, 90] });
});

test('GET /v1/profile: the answers, the chat answers and the two language names', async () => {
  const res = await call(store(maya), '/v1/profile');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ...maya, learningName: 'English', nativeName: 'Spanish', planLevel: 'B1', dailyMinutes: 4 }); // b20: none saved reads 4 // planLevel: b20-level-fit
});

test('GET /v1/profile before onboarding → 404 no_profile', async () => {
  const res = await call(store(null), '/v1/profile');
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: 'no_profile' });
});

// V3 batch 2 (Hamid's yes, 2026-12-08): 20 joins 5, 10 and 15 (docs/product.md 7.0, "Words a day").
test('words a day: 5, 10, 15 or 20 is saved, anything else is refused', async () => {
  const s = store(maya);
  const ok = await call(s, '/v1/profile/words-per-day', 'PUT', { wordsPerDay: 20 });
  expect(ok.status).toBe(200);
  expect(await ok.json()).toMatchObject({ wordsPerDay: 20, name: 'Maya' });
  expect((await call(s, '/v1/profile/words-per-day', 'PUT', { wordsPerDay: 25 })).status).toBe(400);
  expect((await s.view(''))!.wordsPerDay).toBe(20);
});

test('app language: native or target is saved; with no profile → 404', async () => {
  const ok = await call(store(maya), '/v1/profile/app-language', 'PUT', { appLanguage: 'native' });
  expect(await ok.json()).toMatchObject({ appLanguage: 'native' });
  expect((await call(store(maya), '/v1/profile/app-language', 'PUT', { appLanguage: 'fr' })).status).toBe(400);
  expect((await call(store(null), '/v1/profile/app-language', 'PUT', { appLanguage: 'target' })).status).toBe(404);
});

test('no login → 401', async () => {
  const app = createApp({ keys: t.keys, issuer: ISSUER, users, profileView: store(maya) });
  expect((await app.request('/v1/memory')).status).toBe(401);
  expect((await app.request('/v1/profile')).status).toBe(401);
});
