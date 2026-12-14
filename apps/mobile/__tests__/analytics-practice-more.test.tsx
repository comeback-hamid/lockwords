import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { setClient } from '@/analytics';
import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { resetPractice, setPracticeMinutes, setSessionSecondsForTests } from '@/practice/session';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import type { Round } from '@/review/types';
import * as KeyStore from '@/platform/key-store';

// The practice more page's analytics (2026-12-14): the page shown, a changed pick of 2 · 3 · 4, and whether the
// learner kept the pick or changed it before "Practice for N more minutes". Set up as practice-end-screens.test.tsx.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('@/auth/boot', () => ({
  api: { fetchRoundItems: jest.fn(), fetchReviewHome: jest.fn(), nextRound: jest.fn(), fetchKaiNotice: jest.fn(), closeWidgetCard: jest.fn(), swipeCard: jest.fn(), answerCheck: jest.fn(), undoSwipe: jest.fn(), fetchMemory: jest.fn(), fetchSummary: jest.fn(), fetchProfile: jest.fn(), savePracticeTime: jest.fn() },
}));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k), mockClear: () => kept.clear() };
});
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/kai/kai', () => {
  const { View } = jest.requireActual('react-native');
  return { Kai: ({ state = 'idle' }: { state?: string }) => <View testID={`kai-${state}`} />, kaiSizeFor: (n: number) => n };
});

const mockApi = jest.mocked(api);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 50))));
let next = 0;
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Numbers', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, planted: true, canUseIt: true });
const round = (n: number): Round => {
  const cards = Array.from({ length: n }, () => card(next++));
  return { items: cards.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards, canContinue: true };
};
async function toMorePage() {
  await screen.findByRole('button', { name: 'Got it' });
  await act(() => setSessionSecondsForTests(600));
  await fireEvent.press(await screen.findByRole('button', { name: 'Got it' }));
  for (let i = 0; i < 4 && getRound().phase === 'end'; i++) {
    await fireEvent.press(await screen.findByTestId('end-card', {}, { timeout: 3000 }));
    await settle();
  }
  await screen.findByText('How much time do you have?');
}

let events: [string, unknown?][] = [];
const named = (prefix: string) => events.filter(([e]) => e.startsWith(prefix));
beforeEach(() => {
  jest.clearAllMocks();
  (KeyStore as unknown as { mockClear(): void }).mockClear();
  events = [];
  setClient({ capture: (event, props) => void events.push([event, props]), identify: () => {}, reset: () => {} });
  next = 0;
  resetPractice();
  setPracticeMinutes(2);
  setRound([]);
  setOpenInTab(false);
  mockApi.fetchRoundItems.mockResolvedValue(round(8) as never);
  mockApi.nextRound.mockResolvedValue({ ...round(0), canContinue: false } as never);
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 8, widgetCardOpen: false } as never);
  mockApi.fetchKaiNotice.mockResolvedValue(null as never);
  mockApi.fetchSummary.mockResolvedValue({ streakDays: 2, goalReached: true, goalMinutes: 2, practiceSeconds: 0, today: { planted: 1, watered: 1 } } as never);
  mockApi.fetchProfile.mockResolvedValue({ name: 'Maya' } as never);
  mockApi.swipeCard.mockImplementation(async (id: string) => ({ id, stage: 1, planted: true, known: false, hard: false, backInDays: 1, again: false }) as never);
  mockApi.savePracticeTime.mockResolvedValue(undefined as never);
});
afterEach(() => setClient(null));

test('the page shown once; the kept pick (3) goes with changed: false', async () => {
  await render(<ReviewScreen />);
  await toMorePage();
  await fireEvent.press(screen.getByRole('button', { name: 'Practice for 3 more minutes' }));
  expect(named('practice_more')).toEqual([
    ['practice_more_shown', {}],
    ['practice_more_tapped', { minutes: 3, from: 'more', changed: false }],
  ]);
});

test('a tap on another number is said with the number before it; the same number again says nothing', async () => {
  await render(<ReviewScreen />);
  await toMorePage();
  await fireEvent.press(screen.getByTestId('more-choice-3')); // already the pick
  await fireEvent.press(screen.getByTestId('more-choice-4'));
  await fireEvent.press(screen.getByRole('button', { name: 'Practice for 4 more minutes' }));
  expect(named('practice_more')).toEqual([
    ['practice_more_shown', {}],
    ['practice_more_minutes_picked', { minutes: 4, before: 3 }],
    ['practice_more_tapped', { minutes: 4, from: 'more', changed: true }],
  ]);
});
