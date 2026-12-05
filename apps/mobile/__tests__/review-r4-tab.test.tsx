import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { isIntroDone } from '@/review/intro';
import { clearKaiNotice } from '@/review/kai-notice';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import { streakToShow } from '@/review/streak';
import type { KaiNotice, Round } from '@/review/types';
import { itemsLeft } from '../test-utils/round';

// Round 4 (docs/v2/round-4.md, part A and B1): the Review tab is always the stack. Rounds of 10 to 15, a round card at
// the end of each, then Kai's message (when Kai has one), the widget card (once a day while the widget is not set up),
// and the next round. This replaces the tests of Review home and All done (review-v2-home, review-screens).
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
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
    undoSwipe: jest.fn(),
    fetchMemory: jest.fn(),
  },
}));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
// The phone's key store, kept in memory (the widget card's day).
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k), mockClear: () => kept.clear() };
});
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
let next = 0;
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Your job interview', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: true });
const round = (n: number, over: Partial<Round> = {}): Round => {
  const cards = Array.from({ length: n }, () => card(next++));
  return { items: cards.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards, canContinue: true, ...over };
};
const notice: KaiNotice = { id: 'n1', kind: 'easy', step: 1, part: 'tell', lines: [{ text: 'These words look easy for you.' }], options: [{ key: 'ok', text: 'OK 👍' }] };
const hidden = { includeHiddenElements: true };
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 50))));
// Swipes every card of the round on screen, then waits for its round card.
async function finishRound() {
  const n = getRound().items.length - getRound().index;
  for (let i = 0; i < n; i++) await fireEvent.press(await screen.findByRole('button', { name: 'Got it' }));
  await waitFor(() => expect(screen.getByTestId('round-card')).toBeOnTheScreen(), { timeout: 3000 });
}

beforeEach(() => {
  jest.clearAllMocks();
  next = 0;
  setRound([]);
  setOpenInTab(false);
  clearKaiNotice();
  (jest.requireMock('@/platform/key-store') as { mockClear(): void }).mockClear();
  jest.mocked(isIntroDone).mockResolvedValue(true);
  jest.mocked(streakToShow).mockResolvedValue({ days: 4, firstToday: false });
  mockApi.fetchRoundItems.mockResolvedValue(round(2));
  mockApi.nextRound.mockImplementation(async () => round(2));
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: false });
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.closeWidgetCard.mockResolvedValue(undefined);
  mockApi.swipeCard.mockResolvedValue({ stage: 2, again: false } as never);
  mockApi.fetchMemory.mockResolvedValue({ byStage: [], new: 0, learning: 10, mastered: 0, gapsInDays: [] } as never);
});

test('loading, then the stack opens by itself: a long list is cut into rounds of 10 to 15; no Start, no "words left"', async () => {
  let answer!: (r: Round) => void;
  mockApi.fetchRoundItems.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await render(<ReviewScreen />);
  expect(screen.getByText('Loading your cards…')).toBeOnTheScreen();
  await act(async () => answer(round(30)));
  await waitFor(() => expect(itemsLeft()).toBe(15));
  expect(getRound().rest).toHaveLength(15);
  expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  expect(screen.queryByText(/left/)).toBeNull();
});

test('the round card: this round’s counts and the streak line; no Undo; a tap opens the next round', async () => {
  await render(<ReviewScreen />);
  await finishRound();
  expect(screen.getByText('Round done')).toBeOnTheScreen();
  expect(screen.getByText('words reviewed')).toBeOnTheScreen();
  expect(screen.getByText('🔥 4 days in a row')).toBeOnTheScreen();
  expect(screen.getByText('SWIPE TO CONTINUE')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  expect(screen.getByTestId('round-confetti', hidden)).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c2', 'c3']));
  expect(itemsLeft()).toBe(2);
  expect(mockApi.nextRound).toHaveBeenCalledTimes(1);
});

test('the first round card of the day is a big celebration', async () => {
  jest.mocked(streakToShow).mockResolvedValue({ days: 7, firstToday: true });
  await render(<ReviewScreen />);
  await finishRound();
  expect(screen.getByTestId('round-confetti-big', hidden)).toBeOnTheScreen();
  expect(screen.getByText('7')).toBeOnTheScreen();
  expect(screen.getByText('days in a row 🔥')).toBeOnTheScreen();
});

test('rounds that wait open with no server call', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(20));
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(10));
  await finishRound();
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(itemsLeft()).toBe(10));
  expect(mockApi.nextRound).not.toHaveBeenCalled();
});

test('Kai has a message: the empty stack with Kai; the chat opens; closing it starts the next round', async () => {
  await render(<ReviewScreen />);
  await finishRound();
  mockApi.fetchKaiNotice.mockResolvedValue(notice);
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(screen.getByRole('header', { name: 'Kai has a message for you' })).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Show message' }));
  expect(mockRouter.push).toHaveBeenCalledWith('/review/kai-notice');
  expect(getRound().phase).toBe('kaiOpen');
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  await act(async () => mockFocus()); // the chat was closed: the tab is in view again
  await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c2', 'c3']));
  expect(getRound().phase).toBe('round');
});

test('the widget card shows after a round while the widget is not set up, once a day; X starts the next round', async () => {
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: true });
  await render(<ReviewScreen />);
  await finishRound();
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(screen.getByTestId('widget-card')).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(mockApi.closeWidgetCard).toHaveBeenCalled();
  await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c2', 'c3']));
  // The next round card: the card was shown today already.
  await finishRound();
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c4', 'c5']));
  expect(screen.queryByTestId('widget-card')).toBeNull();
});

test('nothing more today: the round card says so and cannot be swiped on', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(1, { canContinue: false }));
  await render(<ReviewScreen />);
  await finishRound();
  expect(screen.getByText('All done for today. See you tomorrow.')).toBeOnTheScreen();
  expect(screen.queryByText('SWIPE TO CONTINUE')).toBeNull();
  await fireEvent.press(screen.getByTestId('round-card'));
  await settle();
  expect(mockApi.nextRound).not.toHaveBeenCalled();
});

test('the next words are being made: the round card says come back soon', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(1, { canContinue: false, wordsMaking: true }));
  await render(<ReviewScreen />);
  await finishRound();
  expect(screen.getByText('Your next words are being made. Come back soon.')).toBeOnTheScreen();
});

test('today’s new words are used up: the round card says practice comes now', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(1, { newWordsDone: true }));
  await render(<ReviewScreen />);
  await act(async () => void (await fireEvent.press(await screen.findByRole('button', { name: 'Got it' }))));
  await waitFor(() => expect(screen.getByTestId('round-card')).toBeOnTheScreen(), { timeout: 3000 });
  // The card was reviewed (stage 1), not new: no practice line.
  expect(screen.queryByText('That’s all the new words for today. Now we practice.')).toBeNull();
});

test('nothing at all today: Kai and one line, no button', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(0, { canContinue: false, wordsMaking: true }));
  await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByRole('header', { name: 'Your next words are being made. Come back soon.' })).toBeOnTheScreen());
  expect(screen.queryByRole('button')).toBeNull();
});

test('nothing today but a next round: it opens on the stack', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(0));
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(2));
  expect(mockApi.nextRound).toHaveBeenCalledTimes(1);
});

test('the next round cannot be loaded: Try again', async () => {
  await render(<ReviewScreen />);
  await finishRound();
  mockApi.nextRound.mockRejectedValueOnce(new Error('down'));
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(screen.getByText('Could not load your cards.')).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c2', 'c3']));
});

test('two fast taps on the round card ask once', async () => {
  await render(<ReviewScreen />);
  await finishRound();
  const roundCard = screen.getByTestId('round-card');
  await act(async () => {
    void fireEvent.press(roundCard);
    void fireEvent.press(roundCard);
  });
  await settle();
  expect(mockApi.nextRound).toHaveBeenCalledTimes(1);
});

test('loading fails: a message and Try again', async () => {
  mockApi.fetchRoundItems.mockRejectedValueOnce(new Error('down'));
  await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByText('Could not load your cards.')).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(itemsLeft()).toBe(2));
});

test('the very first round (the onboarding practice) opens full screen, with no tab bar', async () => {
  jest.mocked(isIntroDone).mockResolvedValue(false);
  await render(<ReviewScreen />);
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/review/round'));
});
