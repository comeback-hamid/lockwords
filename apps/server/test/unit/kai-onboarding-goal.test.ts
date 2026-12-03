import { beforeAll, expect, test } from 'vitest';

import { createApp, type ChatAnswers, type ProfilesStore, type UsersStore } from '../../src/app.js';
import { checkTurn, fixtureOnboardingKai, onboardingPrompt, type OnboardingInput, type OnboardingTurn } from '../../src/kai/onboarding.js';
import { claudeOnboardingKai } from '../../src/kai/onboarding-claude.js';
import { ENGLISH_SCRIPT } from '../../src/kai/script.js';
import type { Learner } from '../../src/plan/learner.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Round 2, part 8 (docs/v2/round-2.md): Kai always asks one goal question, and `answers.goal` is what the learner said.

const learner: Learner = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', knownWords: 2400, cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, name: 'Maya', occupation: null, targetDate: null, targetNote: null, firstWords: null };
const input = (turns: OnboardingTurn[] = [], l: Partial<Learner> = {}): OnboardingInput => ({ learner: { ...learner, ...l }, turns, today: '2026-12-03' });
const kai = (text: string): OnboardingTurn => ({ from: 'kai', text });
const me = (text: string): OnboardingTurn => ({ from: 'user', text });
const two = [kai('What do you do?'), me('Founder'), kai('What do you want to reach?'), me('Talk with clients without stress')];

test('answers.goal: kept short like every answer, left out when empty', () => {
  const raw = (goal: string) => ({ lines: [], options: [], done: true, answers: { occupation: 'Founder', goal, targetDate: '', targetNote: '', firstWords: '' } });
  expect(checkTurn(input(two), raw('  Talk with clients without stress ')).answers).toEqual({ occupation: 'Founder', goal: 'Talk with clients without stress' });
  expect(checkTurn(input(two), raw('')).answers).toEqual({ occupation: 'Founder' });
  expect(checkTurn(input(two), raw('x'.repeat(400))).answers.goal).toHaveLength(300);
});

test('the goal answer is kept for every picked goal, also one with no date', () => {
  const raw = { lines: [], options: [], done: true, answers: { occupation: '', goal: 'Read novels', targetDate: '2027-01-20', targetNote: 'x', firstWords: '' } };
  expect(checkTurn(input(two, { goal: 'brain' }), raw).answers).toEqual({ goal: 'Read novels' });
});

test('the prompt: the goal question is always the second question, about the next 3 to 6 months', () => {
  const { system } = onboardingPrompt(input());
  expect(system).toMatch(/3 to 6 months/);
  expect(system).toMatch(/"goal"/);
  for (const goal of ['work', 'brain', 'exam', 'family_friends'] as const) {
    const second = onboardingPrompt(input([kai('What do you do?'), me('Founder')], { goal })).prompt;
    expect(second).toMatch(/ask the goal question now/i);
  }
  expect(onboardingPrompt(input()).prompt).not.toMatch(/ask the goal question now/i);
  expect(onboardingPrompt(input(two)).prompt).not.toMatch(/ask the goal question now/i);
});

test('the prompt: Kai does not push for a date', () => {
  expect(onboardingPrompt(input()).system).toMatch(/never push for a date/i);
});

test('the real Kai is asked for the goal in its answers', async () => {
  const seen: string[] = [];
  const fetchFn = (async (_url: unknown, init?: { body?: string }) => {
    seen.push(init?.body ?? '');
    return new Response(JSON.stringify({ content: [{ type: 'text', text: '{"lines":[{"text":"What do you do?","translation":""}],"options":[],"done":false,"answers":{"occupation":"","goal":"","targetDate":"","targetNote":"","firstWords":""}}' }] }), { status: 200 });
  }) as unknown as typeof fetch;
  await claudeOnboardingKai('k', fetchFn).next(input());
  const schema = JSON.parse(seen[0]!).output_config.format.schema;
  expect(schema.properties.answers.properties).toHaveProperty('goal');
  expect(schema.properties.answers.required).toContain('goal');
});

async function play(l: Partial<Learner>, answers: string[]) {
  const turns: OnboardingTurn[] = [];
  const seen = [];
  for (let i = 0; i <= answers.length; i++) {
    const r = checkTurn(input(turns, l), await fixtureOnboardingKai.next(input(turns, l)));
    seen.push(r);
    if (r.done) break;
    turns.push(kai(r.lines.map((x) => x.text).join(' ')), me(answers[i]!));
  }
  return seen;
}

test('stand-in: the second question is the goal question, with options, for every goal', async () => {
  for (const goal of ['work', 'travel', 'exam', 'brain', 'family_friends', 'other'] as const) {
    const seen = await play({ goal }, ['Nurse', 'Talk to my patients', 'You choose for me']);
    expect(seen[1]!.lines.at(-1)!.text).toMatch(/3 to 6 months/);
    expect(seen[1]!.options!.length).toBeGreaterThanOrEqual(2);
    expect(seen.at(-1)).toMatchObject({ done: true, answers: { occupation: 'Nurse', goal: 'Talk to my patients' } });
  }
});

test('stand-in: a skipped goal question leaves no goal; no date in the answer means no date', async () => {
  const seen = await play({ goal: 'work' }, ['Nurse', 'skip', 'Words for my interview']);
  expect(seen.at(-1)!.answers).toEqual({ occupation: 'Nurse', firstWords: 'Words for my interview' });
});

test('the script has a built-in goal question for when the server cannot ask', () => {
  expect(ENGLISH_SCRIPT.askGoal).toMatch(/3 to 6 months/);
});

// --- PUT /v1/profile/chat keeps the goal answer, apart from the goal picked before the chat ---

let t: Awaited<ReturnType<typeof makeTestKeys>>;
beforeAll(async () => {
  t = await makeTestKeys();
});
test('PUT /v1/profile/chat: `goal` is saved as the goal answer; a body without it (an older app) still works', async () => {
  const saved: ChatAnswers[] = [];
  const users: UsersStore = { upsert: async (id, isGuest) => ({ id, isGuest, createdAt: new Date() }) };
  const profiles: ProfilesStore = { upsert: async (_id, p) => p, get: async () => null, setChat: async (_id, answers) => (saved.push(answers), true) };
  const app = createApp({ keys: t.keys, issuer: ISSUER, users, profiles });
  const put = async (body: unknown) => app.request('/v1/profile/chat', { method: 'PUT', headers: { Authorization: `Bearer ${await t.token()}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const res = await put({ name: 'Maya', occupation: 'Founder', goal: 'Talk with clients without stress', firstWords: 'Pitch to investors' });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ goal: 'Talk with clients without stress' });
  expect(saved[0]).toEqual({ name: 'Maya', occupation: 'Founder', goalAnswer: 'Talk with clients without stress', firstWords: 'Pitch to investors' });
  expect((await put({ name: 'Maya', firstWords: 'Pitch to investors' })).status).toBe(200);
  expect(saved[1]).toEqual({ name: 'Maya', firstWords: 'Pitch to investors' });
  expect((await put({ goal: 'x'.repeat(301) })).status).toBe(400);
});
