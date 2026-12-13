import { beforeAll, expect, test } from 'vitest';

import { createApp, type ProfilesStore, type UsersStore } from '../../src/app.js';
import type { KaiStore } from '../../src/kai/chat.js';
import { fixtureKaiChat, type KaiChat, type KaiContext } from '../../src/llm/kai-chat.js';
import { checksPrompt } from '../../src/llm/quick-checks.js';
import type { Profile } from '../../src/onboarding/profile.js';
import type { Learner } from '../../src/plan/learner.js';
import { practiceOf } from '../../src/plan/learner.js';
import { levelCode, planCefr } from '../../src/plan/template.js';
import type { ProfileView, ProfileViewStore } from '../../src/profile/store.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// b20-level-fit, server A (Hamid, 2026-12-12; docs/vocab-engine.md 2.6): the plan level is the learner's pick, moved
// one level toward the word test when they are two or more levels apart. One apart or the same: the pick.
// "Advanced" with a C1 or C2 test: C1. No test: the pick. Brand new: A0.

type Level = Profile['level'];
const rows: [Level, string | null, string][] = [
  ['advanced', 'A2', 'b1'],
  ['beginner', 'B2', 'b2'], // 2026-12-13: a higher test wins
  ['beginner', 'C1', 'c1'],
  ['intermediate', 'A2', 'b1'],
  ['intermediate', 'B2', 'b2'],
  ['some_basics', 'A2', 'a2'],
  ['advanced', 'C1', 'c1'],
  ['advanced', 'C2', 'c2'],
  ['advanced', 'A1', 'b1'],
  ['advanced', 'B1', 'b2'],
  ['some_basics', null, 'a2'],
  ['beginner', 'A2', 'a2'],
  ['intermediate', 'C1', 'c1'],
  ['some_basics', 'A1', 'a2'],
];

test.each(rows)('pick %s, test %s → plan %s', (level, cefr, plan) => {
  expect(levelCode({ level, cefr })).toBe(plan);
});

test('brand new is A0 whatever the profile holds; a test we cannot read counts as no test', () => {
  expect(levelCode({ level: 'brand_new', cefr: 'B2' })).toBe('a0');
  expect(levelCode({ level: 'intermediate', cefr: 'X9' })).toBe('b1');
  expect(levelCode({ level: 'intermediate', cefr: ' b2 ' })).toBe('b2'); // read after a trim; higher, so it wins
});

test('planCefr: the plan level as Kai and the answers write it', () => {
  expect(planCefr({ level: 'advanced', cefr: 'A2' })).toBe('B1');
  expect(planCefr({ level: 'brand_new', cefr: null })).toBe('A0');
});

test('quick checks are written for the plan level, not the raw test level', () => {
  const l = { learningLanguage: 'en', nativeLanguage: 'es', level: 'advanced', cefr: 'A2', knownWords: 1600 } as Learner;
  expect(checksPrompt(l, [{ word: 'tip' }], 'native')).toContain('(level B1)');
});

test('the practice language follows the plan level', () => {
  // Hamid 2026-12-13: Beginner + a B2 test = B2 again (a higher test wins), so from B1 the learned language.
  expect(practiceOf({ level: 'beginner', cefr: 'B2', chatLanguage: null })).toBe('target');
  expect(practiceOf({ level: 'advanced', cefr: 'A1', chatLanguage: null })).toBe('target'); // lower test: B1, in between
});

// ---- Routes ----
let t: Awaited<ReturnType<typeof makeTestKeys>>;
beforeAll(async () => {
  t = await makeTestKeys();
});
const users: UsersStore = { upsert: async (id, isGuest) => ({ id, isGuest, createdAt: new Date() }) };
const headers = async () => ({ Authorization: `Bearer ${await t.token({ sub: crypto.randomUUID() })}`, 'Content-Type': 'application/json' });

test("Kai's chat is told the plan level", async () => {
  const profile: Profile = { learningLanguage: 'Spanish', nativeLanguage: 'English', level: 'advanced', knownWords: 1600, cefr: 'A2', goal: 'travel', goalOther: null, interests: [] };
  const profiles: ProfilesStore = { upsert: async (_u, p) => p, get: async () => profile, setChat: async () => true };
  const seen: KaiContext[] = [];
  const kaiChat: KaiChat = { answer: async (c) => (seen.push(c), fixtureKaiChat.answer(c)) };
  const kai: KaiStore = {
    messages: async () => [],
    lastOpeningAt: async () => null,
    userTurnsSince: async () => 0,
    notes: async () => [],
    facts: async () => ({ name: 'Maya', translationOn: null, words: { total: 0, reviewedLastDay: 0, dueNow: 0, sample: [] } }),
    setTranslation: async () => true,
    addTurn: async () => ({ userMessage: null, messages: [] }),
  } as unknown as KaiStore;
  const app = createApp({ keys: t.keys, issuer: ISSUER, users, profiles, kai, kaiChat, kaiNow: () => new Date('2026-12-12T10:00:00Z') });
  await app.request('/v1/kai/chat/turns', { method: 'POST', headers: await headers(), body: JSON.stringify({ text: 'Hola' }) });
  expect(seen[0]?.cefr).toBe('B1');
});

test('GET /v1/profile carries planLevel', async () => {
  const view: ProfileView = { learningLanguage: 'en', nativeLanguage: 'es', level: 'beginner', cefr: 'B2', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, appLanguage: null, name: null, occupation: null, targetDate: null, targetNote: null };
  const profileView: ProfileViewStore = { view: async () => view, change: async () => view, words: async () => [] };
  const res = await createApp({ keys: t.keys, issuer: ISSUER, users, profileView }).request('/v1/profile', { headers: await headers() });
  expect(await res.json()).toMatchObject({ cefr: 'B2', planLevel: 'B2' });
});

test('POST /v1/word-test/estimate: planLevel only when the request names the pick', async () => {
  const app = createApp({ keys: t.keys, issuer: ISSUER, users });
  const known = { A: [], B: [] };
  const plain = await app.request('/v1/word-test/estimate', { method: 'POST', headers: await headers(), body: JSON.stringify({ language: 'en', known }) });
  expect(plain.status).toBe(200);
  const p = (await plain.json()) as { cefr: string; planLevel?: string };
  expect(p.cefr).toBe('A1');
  expect(p).not.toHaveProperty('planLevel');
  const picked = await app.request('/v1/word-test/estimate', { method: 'POST', headers: await headers(), body: JSON.stringify({ language: 'en', known, level: 'advanced' }) });
  expect(await picked.json()).toMatchObject({ cefr: 'A1', planLevel: 'B1' });
  const fresh = await app.request('/v1/word-test/estimate', { method: 'POST', headers: await headers(), body: JSON.stringify({ language: 'en', known, level: 'beginner' }) });
  expect(await fresh.json()).toMatchObject({ cefr: 'A1', planLevel: 'A1' });
  const bad = await app.request('/v1/word-test/estimate', { method: 'POST', headers: await headers(), body: JSON.stringify({ language: 'en', known, level: 'expert' }) });
  expect(bad.status).toBe(400);
});
