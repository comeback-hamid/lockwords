import { api } from '@/auth/boot';
import { SECURE_KEYS } from '@/auth/session-storage';
import {
  PRACTICE_KEY,
  doneToday,
  endSession,
  fromServer,
  goalHit,
  goalSeconds,
  loadPractice,
  moreSession,
  practiceRun,
  practiceState,
  practiceTouch,
  resetPractice,
  sessionSeconds,
  setPracticeMinutes,
  toMorePage,
} from '@/practice/session';

// b20-practice-minutes (specs/review/mobile): today's active seconds are kept on the phone and sent to the server
// every 30 seconds while the clock runs, when the app leaves the front, and at the goal. A session starts at 0:00.
jest.mock('@/auth/boot', () => ({ api: { savePracticeTime: jest.fn() } }));
const mockSave = api.savePracticeTime as jest.Mock;
const mockStore = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));

const NOON = new Date(2026, 11, 12, 12, 0, 0);
const flush = () => new Promise((r) => jest.requireActual<typeof globalThis>('timers').setImmediate(r));
// The learner is on the practice screen and touches it every 10 s for `s` seconds.
async function practice(s: number) {
  for (let i = 0; i < s; i++) {
    if (i % 10 === 0) practiceTouch();
    jest.advanceTimersByTime(1000);
  }
  await Promise.resolve();
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOON, doNotFake: ['setImmediate'] });
  mockStore.clear();
  mockSave.mockReset().mockResolvedValue({});
  resetPractice();
  setPracticeMinutes(4);
});
afterEach(() => {
  practiceRun(false);
  jest.useRealTimers();
});

test('the kept key is cleared on a fresh install', () => {
  expect(SECURE_KEYS).toContain(PRACTICE_KEY);
});

test('a session counts from 0:00 to the minutes; the goal is hit at 4:00', async () => {
  expect(goalSeconds()).toBe(240);
  practiceRun(true);
  await practice(120);
  expect(sessionSeconds()).toBe(120);
  expect(goalHit()).toBe(false);
  await practice(120);
  expect(goalHit()).toBe(true);
});

test('sent every 30 seconds while running, and at once when the app leaves the front', async () => {
  practiceRun(true);
  await practice(31);
  expect(mockSave).toHaveBeenCalledWith(30);
  await practice(5);
  practiceRun(false);
  await flush();
  expect(mockSave).toHaveBeenLastCalledWith(36);
});

test('a send that fails is sent again later, and the clock goes on', async () => {
  mockSave.mockRejectedValue(new Error('offline'));
  practiceRun(true);
  await practice(31);
  expect(sessionSeconds()).toBe(31);
  mockSave.mockResolvedValue({});
  await practice(30);
  expect(mockSave).toHaveBeenLastCalledWith(60); // tried again 30 s after the failed try
});

test('a restart the same review day keeps the seconds', async () => {
  practiceRun(true);
  await practice(160);
  practiceRun(false);
  await flush();
  resetPractice({ keepStore: true });
  await loadPractice();
  expect(sessionSeconds()).toBe(160);
});

test('the larger of the phone and the server wins', () => {
  fromServer({ practiceSeconds: 90, goalMinutes: 3 });
  expect(sessionSeconds()).toBe(90);
  expect(goalSeconds()).toBe(180);
  fromServer({ practiceSeconds: 10, goalMinutes: 3 });
  expect(sessionSeconds()).toBe(90);
});

test('after 04:00 the clock starts again at 0:00', async () => {
  practiceRun(true);
  await practice(100);
  practiceRun(false);
  jest.setSystemTime(new Date(2026, 11, 13, 4, 30));
  practiceRun(true);
  expect(sessionSeconds()).toBe(0);
  expect(practiceState().stage).toBe('play');
});

test('the goal ends the session; "more" starts a new one at 0:00, "done" keeps the done page all day', async () => {
  practiceRun(true);
  await practice(240);
  endSession();
  expect(practiceState().stage).toBe('ended');
  expect(mockSave).toHaveBeenLastCalledWith(240);
  toMorePage();
  expect(practiceState().stage).toBe('more');
  moreSession();
  expect(practiceState()).toMatchObject({ stage: 'play', extra: true });
  expect(sessionSeconds()).toBe(0);
  doneToday();
  expect(practiceState().stage).toBe('done');
  resetPractice({ keepStore: true });
  await loadPractice();
  expect(practiceState().stage).toBe('done');
});

test('the goal follows the learner’s minutes', () => {
  setPracticeMinutes(2);
  expect(goalSeconds()).toBe(120);
});
