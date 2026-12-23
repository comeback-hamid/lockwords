import { act, render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { IDLE_MS } from '@/practice/clock';
import { practiceRun, practiceTouch, resetPractice, sessionSeconds, setPracticeMinutes, useSessionClock } from '@/practice/session';

// Hamid, 2026-12-23: "Timer sometimes stops for no reason and then it starts again." A learner who reads a card or
// thinks about a word is practicing. Real answers (14 days, 1,101 gaps): 17% took longer than 10 s, 3% longer than 30 s.
jest.mock('@/auth/boot', () => ({ api: { savePracticeTime: jest.fn(async () => ({})) } }));
jest.mock('@/platform/key-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => {}), deleteItemAsync: jest.fn(async () => {}) }));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 23, 12, 0, 0), doNotFake: ['setImmediate'] });
  resetPractice();
  setPracticeMinutes(4);
});
afterEach(() => {
  practiceRun(false);
  jest.useRealTimers();
});

test('reading one card for 28 seconds with no touch: every second counts', () => {
  practiceRun(true);
  practiceTouch();
  jest.advanceTimersByTime(28_000);
  expect(sessionSeconds()).toBe(28);
});

test('the phone lies on the table: after 30 seconds with no touch the clock stands still', () => {
  expect(IDLE_MS).toBe(30_000);
  practiceRun(true);
  jest.advanceTimersByTime(90_000);
  expect(sessionSeconds()).toBe(30);
  practiceTouch();
  jest.advanceTimersByTime(3_000);
  expect(sessionSeconds()).toBe(33);
});

test('the time on screen never skips a second, also when the phone is late with its timers', async () => {
  const shown: number[] = [];
  function Clock() {
    const { seconds } = useSessionClock();
    shown.push(seconds);
    return <Text>{seconds}</Text>;
  }
  await render(<Clock />);
  await act(async () => practiceRun(true));
  const t0 = Date.now();
  const at: Record<number, number> = {};
  for (let ms = 0; ms < 20_000; ms += 50) {
    // A busy phone: the time moves on 7 ms more than the timers do, in every step.
    await act(async () => void jest.advanceTimersByTime(50));
    jest.setSystemTime(Date.now() + 7);
    at[shown[shown.length - 1]!] ??= Date.now() - t0;
  }
  const steps = Object.keys(at).map(Number);
  expect(steps).toEqual(steps.map((_, i) => i)); // 0, 1, 2, … with none left out
  // Each second comes up within a third of a second of its real moment.
  for (const s of steps.slice(1)) expect(at[s]! - s * 1000).toBeLessThan(350);
});
