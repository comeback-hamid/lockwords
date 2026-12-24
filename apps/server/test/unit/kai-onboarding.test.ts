import { beforeAll, expect, test } from 'vitest';

import { createApp, type UsersStore } from '../../src/app.js';
import { checkTurn, fixtureOnboardingKai, MAX_QUESTIONS, onboardingPrompt, type OnboardingInput, type OnboardingKai, type OnboardingTurn } from '../../src/kai/onboarding.js';
import { claudeOnboardingKai } from '../../src/kai/onboarding-claude.js';
import type { Learner } from '../../src/plan/learner.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

const learner: Learner = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', knownWords: 2400, cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, name: 'Maya', occupation: null, targetDate: null, targetNote: null, firstWords: null };
const input = (turns: OnboardingTurn[] = [], l: Partial<Learner> = {}): OnboardingInput => ({ learner: { ...learner, ...l }, turns, today: '2026-12-02' });
const kai = (text: string): OnboardingTurn => ({ from: 'kai', text });
const me = (text: string): OnboardingTurn => ({ from: 'user', text });
const line = (text: string) => ({ text, translation: '' });
const raw = (over: Record<string, unknown> = {}) => ({ lines: [line('What do you do?')], options: [], done: false, answers: { occupation: '', targetDate: '', targetNote: '', firstWords: '' }, ...over });

// --- the rules every answer of the model must pass ---

test('a question passes as it is; an empty translation is left out', () => {
  expect(checkTurn(input(), raw({ lines: [{ text: 'You learn English for **work**.', translation: 'Aprendes inglés para el trabajo.' }, line('What do you do?')] }))).toEqual({
    done: false,
    lines: [{ text: 'You learn English for **work**.', translation: 'Aprendes inglés para el trabajo.' }, { text: 'What do you do?' }],
    answers: {},
  });
});

test('an option never has the ** marks: a button shows its text as it is', () => {
  const options = [{ text: 'A **job** interview', translation: 'Una **entrevista**' }, { text: 'Meetings', translation: 'Reuniones' }];
  expect(checkTurn(input(), raw({ options })).options).toEqual([{ text: 'A job interview', translation: 'Una entrevista' }, { text: 'Meetings', translation: 'Reuniones' }]);
});

test('options: 2 to 4 are kept, any other number is dropped', () => {
  const opts = (n: number) => Array.from({ length: n }, (_, i) => ({ text: `Option ${i + 1}`, translation: `Opción ${i + 1}` }));
  expect(checkTurn(input(), raw({ options: opts(3) })).options).toEqual(opts(3));
  expect(checkTurn(input(), raw({ options: opts(1) })).options).toBeUndefined();
  expect(checkTurn(input(), raw({ options: opts(5) })).options).toBeUndefined();
  expect(checkTurn(input(), raw({ options: [...opts(2), opts(2)[0]] })).options).toEqual(opts(2)); // the same option twice counts once
});

test('a question needs at least one line', () => {
  expect(() => checkTurn(input(), raw({ lines: [] }))).toThrow();
});

test('Kai cannot stop before two questions were answered', () => {
  expect(() => checkTurn(input([kai('What do you do?'), me('Designer')]), raw({ done: true }))).toThrow();
});

test(`after ${MAX_QUESTIONS} answers the chat is done, whatever the model says`, () => {
  const turns = Array.from({ length: MAX_QUESTIONS }, (_, i) => [kai(`Question ${i + 1}?`), me('no')]).flat();
  const r = checkTurn(input(turns), raw({ options: [line('A'), line('B')] }));
  expect(r.done).toBe(true);
  expect(r.options).toBeUndefined();
  expect(r.lines).toEqual([]); // a fifth question is not shown
});

test('answers: trimmed, empty ones left out, at most 300 characters', () => {
  const turns = [kai('q'), me('a'), kai('q'), me('a')];
  const r = checkTurn(input(turns), raw({ done: true, lines: [], answers: { occupation: '  Product designer ', targetDate: '', targetNote: '', firstWords: 'x'.repeat(400) } }));
  expect(r.answers).toEqual({ occupation: 'Product designer', firstWords: 'x'.repeat(300) });
});

test('a date is kept only when it is a real day that is not in the past', () => {
  const turns = [kai('q'), me('a'), kai('q'), me('a')];
  const date = (targetDate: string) => checkTurn(input(turns, { goal: 'exam', exam: 'ielts' }), raw({ done: true, lines: [], answers: { occupation: '', targetDate, targetNote: 'ready for my interview', firstWords: '' } })).answers;
  expect(date('2027-01-20')).toEqual({ targetDate: '2027-01-20', targetNote: 'ready for my interview' });
  expect(date('2026-02-30').targetDate).toBeUndefined();
  expect(date('next month').targetDate).toBeUndefined();
  expect(date('2025-01-20').targetDate).toBeUndefined();
});

test('a date is only for an exam (Hamid, 2026-12-23; before: travel, moving and work too)', () => {
  const turns = [kai('q'), me('a'), kai('q'), me('a')];
  for (const goal of ['brain', 'travel', 'move_abroad', 'work'] as const) {
    const r = checkTurn(input(turns, { goal }), raw({ done: true, lines: [], answers: { occupation: '', targetDate: '2027-01-20', targetNote: 'sharp', firstWords: '' } }));
    expect(r.answers).toEqual({});
  }
});

// --- the prompt ---

test('the prompt says what Kai knows, and never lets Kai ask for the level', () => {
  const { system, prompt } = onboardingPrompt(input([kai('What do you do?'), me('I design apps')]));
  expect(system).toMatch(/never ask .*level/i);
  expect(prompt).toContain('Maya');
  expect(prompt).toContain('work');
  expect(prompt).toContain('I design apps');
  expect(prompt).toContain('2026-12-02');
});

test('the date question is offered only for an exam', () => {
  expect(onboardingPrompt(input([], { goal: 'exam', exam: 'ielts' })).prompt).toMatch(/may ask for the day of their exam/i);
  for (const goal of ['brain', 'travel', 'move_abroad', 'work'] as const) expect(onboardingPrompt(input([], { goal })).prompt).toMatch(/do not ask for a date/i);
  expect(onboardingPrompt(input()).system).toMatch(/never ask when/i);
});

// --- the stand-in (local runs and tests) ---

async function play(l: Partial<Learner>, answers: string[]) {
  const turns: OnboardingTurn[] = [];
  const seen = [];
  for (let i = 0; i <= answers.length; i++) {
    const r = checkTurn(input(turns, l), await fixtureOnboardingKai.next(input(turns, l)));
    seen.push(r);
    if (r.done) break;
    turns.push(kai(r.lines.at(-1)!.text), me(answers[i]!));
  }
  return seen;
}

test('stand-in, work goal: job, goal, what first, then done with the answers; a date in the goal is not kept', async () => {
  const seen = await play({}, ['Product designer', 'A job interview on 2027-01-20', 'Words for my interview']);
  expect(seen).toHaveLength(4);
  expect(seen[0]!.options).toBeUndefined(); // the job is an open question
  expect(seen[2]!.options!.length).toBeGreaterThanOrEqual(2);
  expect(seen[3]).toMatchObject({ done: true, answers: { occupation: 'Product designer', firstWords: 'Words for my interview' } });
  expect(seen[3]!.answers.targetDate).toBeUndefined();
  const exam = await play({ goal: 'exam', exam: 'ielts' }, ['Nurse', 'Pass my exam on 2027-01-20', 'Words for speaking']);
  expect(exam[3]!.answers.targetDate).toBe('2027-01-20');
});

test('stand-in, brain goal: two questions and no date', async () => {
  const seen = await play({ goal: 'brain' }, ['no', 'You choose for me']);
  expect(seen).toHaveLength(3);
  expect(seen[2]).toEqual({ done: true, lines: [], answers: {} }); // "no" and "You choose for me" are skips
});

// --- the route ---

let t: Awaited<ReturnType<typeof makeTestKeys>>;
const users: UsersStore = { upsert: async (id, isGuest) => ({ id, isGuest, createdAt: new Date() }) };
beforeAll(async () => {
  t = await makeTestKeys();
});
async function post(body: unknown, opts: { kai?: OnboardingKai; learner?: Learner | null } = {}) {
  const app = createApp({ keys: t.keys, issuer: ISSUER, users, onboardingKai: opts.kai ?? fixtureOnboardingKai, onboardingLearner: async () => (opts.learner === undefined ? learner : opts.learner) });
  const res = await app.request('/v1/kai/onboarding', { method: 'POST', headers: { Authorization: `Bearer ${await t.token()}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

test('route: the first question', async () => {
  const { status, body } = await post({ turns: [] });
  expect(status).toBe(200);
  expect(body.done).toBe(false);
  expect((body.lines as unknown[]).length).toBeGreaterThanOrEqual(1);
});

test('route: no profile yet → 409', async () => {
  expect(await post({ turns: [] }, { learner: null })).toEqual({ status: 409, body: { error: 'no_profile' } });
});

test('route: a bad body → 400', async () => {
  expect((await post({ turns: [{ from: 'kai', text: '' }] })).status).toBe(400);
  expect((await post({})).status).toBe(400);
});

test('route: a wrong answer is asked for once more, then 502', async () => {
  let calls = 0;
  const once: OnboardingKai = { next: async (i) => (++calls === 1 ? { lines: [] } : fixtureOnboardingKai.next(i)) };
  expect((await post({ turns: [] }, { kai: once })).status).toBe(200);
  expect(calls).toBe(2);
  const never: OnboardingKai = { next: async () => { throw new Error('down'); } };
  expect(await post({ turns: [] }, { kai: never })).toEqual({ status: 502, body: { error: 'kai_unavailable' } });
});

// --- the real call (a fake fetch) ---

test('the real call uses the strongest model and sends back the model’s JSON', async () => {
  let sent: { model?: string; system?: string } = {};
  const fakeFetch = (async (_url: unknown, init?: { body?: unknown }) => {
    sent = JSON.parse(String(init?.body)) as typeof sent;
    return new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(raw()) }] }), { status: 200 });
  }) as typeof fetch;
  const r = await claudeOnboardingKai('key', fakeFetch).next(input());
  expect(sent.model).toBe('claude-fable-5-2');
  expect(checkTurn(input(), r).lines).toEqual([{ text: 'What do you do?' }]);
});
