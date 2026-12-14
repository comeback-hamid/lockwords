import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { SECURE_KEYS } from '@/auth/session-storage';
import { ACCESS_KEY, accessNow, forgetAccess, loadAccess, refreshAccess, type Access } from '@/access/access';
import { fitPick, freeLeft, moreChoices, outOfMinutes } from '@/access/limits';
import * as analytics from '@/analytics';
import { setClient } from '@/analytics';
import { openPaywall } from '@/paywall/open';
import { askPracticeStart } from '@/practice/start-ask';
import { endSession, fromServer, moreSession, practiceState, resetPractice, setPracticeMinutes, setSessionSecondsForTests } from '@/practice/session';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import type { Round } from '@/review/types';
import * as KeyStore from '@/platform/key-store';

// free-limits (Hamid, 2026-12-14; openspec/changes/free-limits; Figma "7 · Free version" F1 to F3): free = 4 practice
// minutes a day, counted by the sessions the learner starts. Trial and Pro have no limit. The widget stays free.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('@/auth/boot', () => ({
  api: { fetchRoundItems: jest.fn(), fetchReviewHome: jest.fn(), nextRound: jest.fn(), fetchKaiNotice: jest.fn(), closeWidgetCard: jest.fn(), swipeCard: jest.fn(), answerCheck: jest.fn(), undoSwipe: jest.fn(), fetchMemory: jest.fn(), fetchSummary: jest.fn(), fetchProfile: jest.fn(), savePracticeTime: jest.fn(), fetchAccess: jest.fn(), startPracticeSession: jest.fn() },
}));
jest.mock('@/paywall/open', () => ({ openPaywall: jest.fn() }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k), mockClear: () => kept.clear() };
});
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/kai/kai', () => {
  const { View } = jest.requireActual('react-native');
  return { Kai: ({ state = 'idle' }: { state?: string }) => <View testID={`kai-${state}`} />, kaiSizeFor: (n: number) => n };
});

const mockApi = jest.mocked(api);
const mockPaywall = jest.mocked(openPaywall);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 50))));
const FREE: Access = { plan: 'free', limited: true, limits: { practiceMinutesPerDay: 4, widget: true }, usedMinutesToday: 0, trialAvailable: true };
const PRO: Access = { plan: 'pro', limited: false, limits: { practiceMinutesPerDay: null, widget: true }, usedMinutesToday: 0, trialAvailable: false };
const events: [string, unknown][] = [];
const person: Record<string, unknown>[] = [];

beforeEach(async () => {
  jest.clearAllMocks();
  (KeyStore as unknown as { mockClear(): void }).mockClear();
  await forgetAccess();
  events.length = 0;
  person.length = 0;
  setClient({ capture: (e: string, p?: unknown) => void events.push([e, p ?? {}]), identify: () => {}, reset: () => {} });
  jest.spyOn(analytics, 'setPerson').mockImplementation((p) => void person.push(p));
  mockApi.startPracticeSession.mockImplementation(async (minutes: number) => ({ allowed: true, usedMinutes: minutes, leftMinutes: null }) as never);
});
afterEach(() => {
  setClient(null);
  jest.restoreAllMocks();
});

describe('the rule (src/access/limits.ts)', () => {
  test('free minutes left: none for a learner who is not limited, never below 0', () => {
    expect(freeLeft(null, 8)).toBeNull();
    expect(freeLeft(PRO, 8)).toBeNull();
    expect(freeLeft(FREE, 0)).toBe(4);
    expect(freeLeft(FREE, 3)).toBe(1);
    expect(freeLeft(FREE, 6)).toBe(0);
  });
  test('the choices that fit; out of minutes under 2; the pick moves down to what fits', () => {
    expect(moreChoices(null)).toEqual([2, 3, 4]);
    expect(moreChoices(2)).toEqual([2]);
    expect(moreChoices(3)).toEqual([2, 3]);
    expect(outOfMinutes(null)).toBe(false);
    expect(outOfMinutes(2)).toBe(false);
    expect(outOfMinutes(1)).toBe(true);
    expect(fitPick(3, 2)).toBe(2);
    expect(fitPick(3, null)).toBe(3);
  });
});

describe('the access store (src/access/access.ts)', () => {
  test('never read: not limited', async () => {
    await loadAccess();
    expect(accessNow()).toBeNull();
    expect(freeLeft(accessNow(), 4)).toBeNull();
  });
  test('kept on the phone: offline the limits still apply', async () => {
    await KeyStore.setItemAsync(ACCESS_KEY, JSON.stringify(FREE));
    await loadAccess();
    expect(accessNow()).toMatchObject({ limited: true });
  });
  test('read from the server with the platform, kept, and the plan is a person property', async () => {
    mockApi.fetchAccess.mockResolvedValue(FREE as never);
    await refreshAccess();
    expect(mockApi.fetchAccess).toHaveBeenCalledWith('ios');
    expect(JSON.parse((await KeyStore.getItemAsync(ACCESS_KEY))!)).toMatchObject({ limited: true });
    expect(person).toContainEqual({ plan: 'free' });
  });
  test('a failed read keeps the last answer', async () => {
    mockApi.fetchAccess.mockResolvedValue(FREE as never);
    await refreshAccess();
    mockApi.fetchAccess.mockRejectedValue(new Error('offline'));
    await refreshAccess();
    expect(accessNow()).toMatchObject({ limited: true });
  });
  test('the key is forgotten with the account and on a fresh install', () => {
    expect(SECURE_KEYS).toContain(ACCESS_KEY);
  });
});

describe('sessions are counted on the phone and the server', () => {
  beforeEach(() => {
    resetPractice();
    setPracticeMinutes(2);
  });
  test('the day’s first session at its goal, then each "more" session', async () => {
    endSession();
    await settle();
    expect(mockApi.startPracticeSession).toHaveBeenCalledWith(2, true, 'ios');
    moreSession(2);
    await settle();
    expect(mockApi.startPracticeSession).toHaveBeenLastCalledWith(2, false, 'ios');
    expect(practiceState().usedMinutes).toBe(4);
  });
  test('offline: the phone counts, and the call goes again later, once', async () => {
    mockApi.startPracticeSession.mockRejectedValue(new Error('offline'));
    endSession();
    await settle();
    expect(practiceState().usedMinutes).toBe(2);
    mockApi.startPracticeSession.mockImplementation(async (m: number) => ({ allowed: true, usedMinutes: m, leftMinutes: 2 }) as never);
    moreSession(2);
    await settle();
    const calls = mockApi.startPracticeSession.mock.calls.slice(-2);
    expect(calls).toEqual([
      [2, true, 'ios'],
      [2, false, 'ios'],
    ]);
    expect(practiceState().usedMinutes).toBe(4);
  });
  test('the larger count wins: the server’s summary', () => {
    fromServer({ sessionMinutes: 4 });
    expect(practiceState().usedMinutes).toBe(4);
  });
});

describe('the pages (Figma F1 to F3)', () => {
  let next = 0;
  const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Numbers', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, planted: true, canUseIt: true });
  const round = (n: number): Round => {
    const cards = Array.from({ length: n }, () => card(next++));
    return { items: cards.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards, canContinue: true };
  };
  const gotIt = async () => fireEvent.press(await screen.findByRole('button', { name: 'Got it' }));
  async function toEndOfSession(seconds: number) {
    await screen.findByRole('button', { name: 'Got it' });
    await act(() => setSessionSecondsForTests(seconds));
    await gotIt();
    for (let i = 0; i < 4 && getRound().phase === 'end'; i++) {
      await fireEvent.press(await screen.findByTestId('end-card', {}, { timeout: 3000 }));
      await settle();
    }
  }
  async function asLearner(access: Access, minutes: number) {
    await KeyStore.setItemAsync(ACCESS_KEY, JSON.stringify(access));
    await loadAccess();
    setPracticeMinutes(minutes);
    mockApi.fetchSummary.mockResolvedValue({ streakDays: 2, goalReached: true, goalMinutes: minutes, practiceSeconds: 0, today: { planted: 1, watered: 2 } } as never);
  }

  beforeEach(() => {
    next = 0;
    resetPractice();
    setRound([]);
    setOpenInTab(false);
    mockApi.fetchRoundItems.mockResolvedValue(round(8) as never);
    mockApi.nextRound.mockResolvedValue({ ...round(0), canContinue: false } as never);
    mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 8, widgetCardOpen: false } as never);
    mockApi.fetchKaiNotice.mockResolvedValue(null as never);
    mockApi.fetchSummary.mockResolvedValue({ streakDays: 2, goalReached: true, goalMinutes: 2, practiceSeconds: 0, today: { planted: 1, watered: 2 } } as never);
    mockApi.fetchProfile.mockResolvedValue({ name: 'Maya' } as never);
    mockApi.swipeCard.mockImplementation(async (id: string) => ({ id, stage: 1, planted: true, known: false, hard: false, backInDays: 1, again: false }) as never);
    mockApi.savePracticeTime.mockResolvedValue(undefined as never);
    mockApi.fetchAccess.mockResolvedValue(PRO as never);
  });

  test('F1: after a first session of 2, one button "Practice for 2 more minutes", no chips, the quiet Pro link', async () => {
    await asLearner(FREE, 2);
    await render(<ReviewScreen />);
    await toEndOfSession(120);
    expect(await screen.findByRole('button', { name: 'Practice for 2 more minutes' })).toBeOnTheScreen();
    expect(screen.queryByTestId('more-choices')).toBeNull();
    expect(screen.queryByText('How much time do you have?')).toBeNull();
    expect(screen.getByRole('button', { name: 'Want more time? Try Pro free for 7 days' })).toBeOnTheScreen();
    expect(events).toContainEqual(['practice_more_shown', { left: 2 }]);
  });

  test('Pro: the page as today, 2 · 3 · 4, no Pro link', async () => {
    await asLearner(PRO, 2);
    await render(<ReviewScreen />);
    await toEndOfSession(120);
    await screen.findByText('How much time do you have?');
    expect(screen.getAllByTestId(/^more-choice-/)).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /Try Pro/ })).toBeNull();
    expect(events).toContainEqual(['practice_more_shown', {}]);
  });

  test('F2: after a first session of 3, out of minutes; closing the paywall keeps the page; buying brings the chips back', async () => {
    await asLearner(FREE, 3);
    await render(<ReviewScreen />);
    await toEndOfSession(180);
    expect(await screen.findByText('You’ve used today’s 4 free minutes. With Pro you can practice as long as you like.')).toBeOnTheScreen();
    expect(screen.getByTestId('kai-celebrate')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /more minutes/ })).toBeNull();
    expect(events).toContainEqual(['free_limit_reached', { minutes_used: 3, from: 'more_page' }]);
    mockPaywall.mockResolvedValueOnce('closed');
    await fireEvent.press(screen.getByRole('button', { name: 'Try Pro free for 7 days' }));
    await settle();
    expect(mockPaywall).toHaveBeenCalledWith({ from: 'minutes_used' });
    expect(screen.getByRole('button', { name: 'Try Pro free for 7 days' })).toBeOnTheScreen();
    mockPaywall.mockResolvedValueOnce('purchased');
    await fireEvent.press(screen.getByRole('button', { name: 'Try Pro free for 7 days' }));
    expect(await screen.findByText('How much time do you have?')).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^more-choice-/)).toHaveLength(3);
  });

  test('F2: "See you tomorrow" opens the done page; F3: its link opens the paywall, no "Practice more"', async () => {
    await asLearner(FREE, 4);
    await render(<ReviewScreen />);
    await toEndOfSession(240);
    await fireEvent.press(await screen.findByRole('button', { name: 'See you tomorrow' }));
    expect(await screen.findByRole('header', { name: 'See you tomorrow!' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Practice more' })).toBeNull();
    mockPaywall.mockResolvedValueOnce('closed');
    await fireEvent.press(screen.getByRole('button', { name: 'Want more time? Try Pro free' }));
    expect(mockPaywall).toHaveBeenCalledWith({ from: 'done_link' });
  });

  test('2 + 2: the second session fits, then the page is out of minutes', async () => {
    await asLearner(FREE, 2);
    await render(<ReviewScreen />);
    await toEndOfSession(120);
    await fireEvent.press(await screen.findByRole('button', { name: 'Practice for 2 more minutes' }));
    await screen.findByRole('button', { name: 'Got it' });
    expect(practiceState()).toMatchObject({ extra: true, extraMinutes: 2, usedMinutes: 4 });
    await toEndOfSession(120);
    expect(await screen.findByRole('button', { name: 'Try Pro free for 7 days' })).toBeOnTheScreen();
  });

  test('the Practice button on My plan with no minutes left opens the out-of-minutes page, not a session', async () => {
    await asLearner(FREE, 4);
    await render(<ReviewScreen />);
    await toEndOfSession(240);
    await fireEvent.press(await screen.findByRole('button', { name: 'See you tomorrow' }));
    await screen.findByRole('header', { name: 'See you tomorrow!' });
    await act(() => askPracticeStart());
    expect(await screen.findByRole('button', { name: 'Try Pro free for 7 days' })).toBeOnTheScreen();
    expect(practiceState().extra).toBe(false);
    await waitFor(() => expect(events).toContainEqual(['free_limit_reached', { minutes_used: 4, from: 'practice_button' }]));
  });
});
