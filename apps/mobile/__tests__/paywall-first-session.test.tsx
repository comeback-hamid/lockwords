import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { askToSaveAfterPurchase } from '@/auth/save-ask';
import { takeKaiStart } from '@/kai-tab/start';
import { firstRoundPaywall } from '@/paywall/try-pro';
import { resetPractice, setPracticeMinutes, setSessionSecondsForTests } from '@/practice/session';
import { isIntroDone } from '@/review/intro';
import { clearKaiNotice, forgetKaiNoticeRead } from '@/review/kai-notice';
import { getRound, setOpenInTab, setPhase, setRound } from '@/review/round-store';
import type { Round } from '@/review/types';

// paywall-v3: the end of the very first session. After the Day 1 card and the rating ask the paywall opens by itself (only
// for a learner the server limits), and whatever the learner does there, the way goes on to the next page.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
let mockFocus: () => void = () => {};
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => {
    mockFocus = fn;
    jest.requireActual('react').useEffect(fn, [fn]);
  },
}));
jest.mock('@/auth/boot', () => ({
  api: {
    fetchRoundItems: jest.fn(),
    fetchReviewHome: jest.fn(),
    nextRound: jest.fn(),
    fetchKaiNotice: jest.fn(),
    closeWidgetCard: jest.fn(),
    swipeCard: jest.fn(),
    answerCheck: jest.fn(),
    undoSwipe: jest.fn(),
    fetchMemory: jest.fn(),
    fetchSummary: jest.fn(),
    savePracticeTime: jest.fn(),
  },
}));
jest.mock('@/paywall/try-pro', () => ({ firstRoundPaywall: jest.fn(async () => false), tryPro: jest.fn(async () => false) }));
jest.mock('@/auth/save-ask', () => ({ askToSaveAfterPurchase: jest.fn(async () => {}) }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k), mockClear: () => kept.clear() };
});
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
let next = 0;
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Your job interview', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, planted: true, canUseIt: true });
const round = (n: number, over: Partial<Round> = {}): Round => {
  const cards = Array.from({ length: n }, () => card(next++));
  return { items: cards.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards, canContinue: true, ...over };
};
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 50))));
const mockPaywall = jest.mocked(firstRoundPaywall);
const firstSession = async (dayOne: boolean) => {
  await render(<ReviewScreen />);
  await screen.findByRole('button', { name: 'Got it' });
  await act(async () => setPhase('end', { minutes: 4, extra: false, streakDays: 1, streakFrom: 0, planted: [], watered: [], card: 0, celebrated: true, stamp: '1', ...(dayOne ? { dayOne: true } : {}) }));
  await fireEvent.press(await screen.findByTestId(dayOne ? 'day-one-card' : 'end-card', {}, { timeout: 3000 }));
  await settle();
};

beforeEach(() => {
  jest.clearAllMocks();
  next = 0;
  setRound([]);
  setOpenInTab(false);
  clearKaiNotice();
  forgetKaiNoticeRead();
  takeKaiStart();
  resetPractice();
  setPracticeMinutes(4);
  mockPaywall.mockResolvedValue(false);
  (jest.requireMock('@/platform/key-store') as { mockClear(): void }).mockClear();
  jest.mocked(isIntroDone).mockResolvedValue(true);
  mockApi.fetchRoundItems.mockResolvedValue(round(6));
  mockApi.nextRound.mockImplementation(async () => round(6));
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: false });
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.closeWidgetCard.mockResolvedValue(undefined);
  mockApi.swipeCard.mockImplementation(async (id: string) => ({ id, stage: 2, planted: true, known: false, hard: false, backInDays: 3, again: false }) as never);
  mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 2 } as never);
  mockApi.fetchMemory.mockResolvedValue({ byStage: [], new: 0, learning: 10, mastered: 0, gapsInDays: [] } as never);
  mockApi.fetchSummary.mockResolvedValue({ day: '2026-12-12', name: null, streakDays: 4, goalMinutes: 4, practiceSeconds: 0, goalReached: false, today: { words: 0, minutes: 0, gotIt: 0, hard: 0, tooEasy: 0, easy: 0, known: 0, stages: [], planted: 0, watered: 2 } } as never);
  mockApi.savePracticeTime.mockResolvedValue({} as never);
});

test('the paywall opens after the Day 1 card; while it is open nothing else comes; closed, the way goes on', async () => {
  let close!: (bought: boolean) => void;
  mockPaywall.mockReturnValue(new Promise((r) => (close = r)));
  await firstSession(true);
  await waitFor(() => expect(mockPaywall).toHaveBeenCalledTimes(1));
  expect(getRound().phase).toBe('end');
  await act(async () => close(false));
  await waitFor(() => expect(getRound().phase).toBe('more'));
  expect(askToSaveAfterPurchase).not.toHaveBeenCalled();
});

test('bought there: the next page comes, and then a guest is asked to log in', async () => {
  mockPaywall.mockResolvedValue(true);
  await firstSession(true);
  await waitFor(() => expect(askToSaveAfterPurchase).toHaveBeenCalledTimes(1));
  expect(getRound().phase).toBe('more');
});

test('the paywall breaks: the way still goes on', async () => {
  mockPaywall.mockRejectedValue(new Error('no store'));
  await firstSession(true);
  await waitFor(() => expect(getRound().phase).toBe('more'));
});

test('any later session: no paywall by itself', async () => {
  await firstSession(false);
  await waitFor(() => expect(getRound().phase).toBe('more'));
  expect(mockPaywall).not.toHaveBeenCalled();
});
