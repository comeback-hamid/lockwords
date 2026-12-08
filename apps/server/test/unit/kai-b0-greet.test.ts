import { expect, test } from 'vitest';

import { kaiTurn, OPENING_GAP_MS, type KaiMessage, type KaiStore } from '../../src/kai/chat.js';
import { checkTurn, onboardingPrompt, type OnboardingInput } from '../../src/kai/onboarding.js';
import { fixtureKaiChat } from '../../src/llm/kai-chat.js';
import type { Learner } from '../../src/plan/learner.js';

// V3 batch 0 (Hamid, 2026-12-08, feedback G28 and the screenshot "Hello Hamid! Today you practiced 10 words" in the
// middle of a chat): Kai says hello once.

const msg = (from: 'kai' | 'user', at: Date, opening = false): KaiMessage => ({ id: crypto.randomUUID(), from, text: 'x', translation: null, options: [], opening, createdAt: at });
function storeWith(messages: KaiMessage[]) {
  const saved: unknown[] = [];
  const store: KaiStore = {
    messages: async (_u, limit) => messages.slice(-limit),
    lastOpeningAt: async () => messages.filter((m) => m.opening).at(-1)?.createdAt ?? null,
    userTurnsSince: async () => 0,
    notes: async () => [],
    facts: async () => ({ name: 'Hamid', translationOn: null, words: { total: 0, reviewedLastDay: 0, dueNow: 0, sample: [] } }) as never,
    setTranslation: async () => true,
    addTurn: async (_u, turn) => (saved.push(turn), { userMessage: null, messages: turn.kai.map((l) => ({ ...msg('kai', new Date()), text: l.text })) }),
  };
  return { store, saved };
}
const profiles = { get: async () => ({ learningLanguage: 'fa', nativeLanguage: 'en', level: 'beginner', knownWords: 100, cefr: 'A1', goal: 'family_friends', goalOther: null, interests: [] }) } as never;

test('no hello in the middle of a talk: the chat had a message in the last 12 hours, so the opening says nothing', async () => {
  const now = new Date('2026-12-08T14:50:00Z');
  const { store, saved } = storeWith([msg('kai', new Date('2026-12-07T08:00:00Z'), true), msg('user', new Date('2026-12-08T10:00:00Z')), msg('kai', new Date('2026-12-08T10:00:05Z'))]);
  const r = await kaiTurn({ kai: store, profiles, kaiChat: fixtureKaiChat }, 'u1', null, now);
  expect(r).toMatchObject({ ok: true, messages: [] });
  expect(saved).toHaveLength(0);
});

test('a quiet chat (nothing for 12 hours) still gets its hello', async () => {
  const now = new Date('2026-12-08T14:50:00Z');
  const { store, saved } = storeWith([msg('kai', new Date(now.getTime() - OPENING_GAP_MS - 1000))]);
  const r = await kaiTurn({ kai: store, profiles, kaiChat: fixtureKaiChat }, 'u1', null, now);
  expect(r.ok && r.messages.length).toBeGreaterThan(0);
  expect(saved).toHaveLength(1);
});

// The onboarding chat: the app says "Nice to meet you, Hamid! 🌱" itself, then Kai's first question came with
// "Hi Hamid!" again.
const learner: Learner = { learningLanguage: 'en', nativeLanguage: 'fa', level: 'intermediate', knownWords: 2400, cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, name: 'Hamid', occupation: null, targetDate: null, targetNote: null, firstWords: null };
const input = (): OnboardingInput => ({ learner, turns: [], today: '2026-12-08' });
const raw = (lines: string[]) => ({ lines: lines.map((text) => ({ text, translation: '' })), options: [], done: false, answers: {} });

test('first question: a line that only greets the learner again is dropped', () => {
  expect(checkTurn(input(), raw(['Hi **Hamid**! 👋', 'What do you do? 💼'])).lines).toEqual([{ text: 'What do you do? 💼' }]);
  expect(checkTurn(input(), raw(['Nice to meet you, Hamid! 😊', 'What do you do?'])).lines).toEqual([{ text: 'What do you do?' }]);
  expect(checkTurn(input(), raw(['سلام Hamid!', 'شغلت چیه؟'])).lines).toEqual([{ text: 'شغلت چیه؟' }]);
});

test('first question: a hello in front of the question is taken off, the question stays', () => {
  expect(checkTurn(input(), raw(['Hi Hamid! What do you do? 💼'])).lines).toEqual([{ text: 'What do you do? 💼' }]);
  expect(checkTurn(input(), raw(['Hello, Hamid. So, what do you do?'])).lines).toEqual([{ text: 'So, what do you do?' }]);
});

test('lines that are not a hello stay', () => {
  expect(checkTurn(input(), raw(['You learn English for **work**.', 'What do you do?'])).lines).toHaveLength(2);
  expect(checkTurn(input(), raw(['Hiking is fun!', 'What do you do?'])).lines).toHaveLength(2);
});

test('the prompt tells Kai the app already said hello', () => {
  expect(onboardingPrompt(input()).system).toMatch(/never greet/i);
});
