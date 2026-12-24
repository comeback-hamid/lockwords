import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Text, View } from 'react-native';

import { IDLE_MS, advance, newClock, run, seconds, touched } from '@/practice/clock';
import { PracticeActivity } from '@/practice/activity';
import { loadPractice, practiceRun, practiceTouch, resetPractice, sessionSeconds, setPracticeMinutes, usePracticeClock } from '@/practice/session';

// Practice clock fix (Hamid, 2026-12-13, build 23: "sometimes it's stuck at zero, sometimes at 28 seconds"). The new
// rule (docs/product.md 7.2 "Practice minutes"): the clock counts every second while the app is in front and the
// learner is active, on any screen. No touch, scroll or typing for more than 30 s (10 s until Hamid, 2026-12-23) pauses
// it; the next touch starts it again. The app in the background pauses it. It never goes down.
jest.mock('@/auth/boot', () => ({ api: { savePracticeTime: jest.fn(async () => ({})) } }));
const mockStore = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));

const S = 1000;
const NOON = new Date(2026, 11, 13, 12, 0, 0);
let appListeners: ((s: string) => void)[] = [];
// `s` seconds go by; the learner touches the screen every `every` seconds (0 = never).
const tick = (ms: number) => void jest.advanceTimersByTime(ms);
function spend(s: number, every = 5) {
  for (let i = 0; i < s; i++) {
    if (every && i % every === 0) practiceTouch();
    jest.advanceTimersByTime(S);
  }
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOON, doNotFake: ['setImmediate'] });
  mockStore.clear();
  appListeners = [];
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, l) => {
    appListeners.push(l as (s: string) => void);
    return { remove: () => void (appListeners = appListeners.filter((x) => x !== l)) } as never;
  });
  resetPractice();
  setPracticeMinutes(4);
});
afterEach(() => {
  practiceRun(false);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('the clock (pure)', () => {
  test('the idle time is one named constant: 30 seconds', () => {
    expect(IDLE_MS).toBe(30_000);
  });

  test('no touch for more than 30 s pauses it; the next touch starts it again', () => {
    let c = run(newClock(), 0);
    c = advance(c, 50 * S);
    expect(seconds(c)).toBe(30);
    c = touched(c, 60 * S); // back after a pause: the pause does not count
    expect(seconds(advance(c, 63 * S))).toBe(33);
  });

  test('a touch every few seconds: every second counts', () => {
    let c = run(newClock(), 0);
    for (let t = 1; t <= 60; t++) {
      if (t % 8 === 0) c = touched(c, t * S);
      c = advance(c, t * S);
    }
    expect(seconds(c)).toBe(60);
  });
});

describe('cause: the kept value read while the clock runs (stuck at 0:28)', () => {
  test('reading the kept value does not stop the clock or put it back', async () => {
    practiceRun(true);
    spend(13); // kept on the phone at 0:01, 0:06, 0:11
    expect(sessionSeconds()).toBe(13);
    await act(() => loadPractice()); // the Practice tab loads again (focus, end of the stream, widget tap)
    expect(sessionSeconds()).toBeGreaterThanOrEqual(13); // never down
    spend(4, 0); // no new touch: the last one was 3 s ago, so it still counts
    expect(sessionSeconds()).toBe(17);
  });
});

describe('cause: two owners of one clock (stuck at 0:00)', () => {
  function Owner() {
    usePracticeClock(true);
    return null;
  }
  test('when one screen that ran the clock goes away, the clock still runs for the other', async () => {
    const both = (tab: boolean) => (
      <>
        {tab ? <Owner /> : null}
        <Owner />
      </>
    );
    const view = await render(both(true));
    await view.rerender(both(false)); // the Practice tab lost focus while the full-screen practice opened over it
    spend(20);
    expect(sessionSeconds()).toBe(20);
  });
});

describe('cause: a new review day (04:00) while the clock runs (stuck at 0:00)', () => {
  test('the clock starts again at 0:00 and keeps counting', () => {
    jest.setSystemTime(new Date(2026, 11, 14, 3, 59, 50));
    practiceRun(true);
    spend(20);
    expect(sessionSeconds()).toBeGreaterThanOrEqual(9); // past 04:00: the new day's seconds
    expect(sessionSeconds()).toBeLessThanOrEqual(10);
  });
});

describe('on any screen, while active', () => {
  test('a touch anywhere in the app counts; the app in the background pauses the clock', async () => {
    await render(
      <PracticeActivity on>
        <View testID="any-screen">
          <Text>My plan</Text>
        </View>
      </PracticeActivity>,
    );
    for (let i = 0; i < 30; i++) {
      if (i % 5 === 0) await fireEvent(screen.getByText('My plan'), 'touchStart', { nativeEvent: {} });
      tick(S);
    }
    expect(sessionSeconds()).toBe(30);
    appListeners.forEach((l) => l('background'));
    tick(60 * S);
    expect(sessionSeconds()).toBe(30);
    appListeners.forEach((l) => l('active'));
    for (let i = 0; i < 5; i++) {
      await fireEvent(screen.getByText('My plan'), 'touchStart', { nativeEvent: {} });
      tick(S);
    }
    expect(sessionSeconds()).toBe(35);
  });

  test('idle for more than 30 s: paused; the next touch starts it again', async () => {
    await render(
      <PracticeActivity on>
        <Text>Kai</Text>
      </PracticeActivity>,
    );
    await fireEvent(screen.getByText('Kai'), 'touchStart', { nativeEvent: {} });
    tick(45 * S);
    expect(sessionSeconds()).toBe(30);
    await fireEvent(screen.getByText('Kai'), 'touchStart', { nativeEvent: {} });
    tick(3 * S);
    expect(sessionSeconds()).toBe(33);
  });

  test('off (onboarding not finished): nothing counts', async () => {
    await render(
      <PracticeActivity on={false}>
        <Text>Hi</Text>
      </PracticeActivity>,
    );
    await fireEvent(screen.getByText('Hi'), 'touchStart', { nativeEvent: {} });
    tick(5 * S);
    expect(sessionSeconds()).toBe(0);
  });
});

describe('typing counts', () => {
  test('a key in a text field keeps the clock going', () => {
    const { noteActivity } = jest.requireActual<typeof import('@/practice/activity-note')>('@/practice/activity-note');
    practiceRun(true);
    tick(25 * S);
    noteActivity();
    tick(25 * S);
    expect(sessionSeconds()).toBe(50);
  });
});
