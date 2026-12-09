import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { isIntroDone } from '@/review/intro';
import { clearKaiNotice } from '@/review/kai-notice';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import { streakToShow } from '@/review/streak';
import type { Round } from '@/review/types';
import { tapped } from '@/widgets/tapped';
import { itemsLeft } from '../test-utils/round';

// Item 128 (Hamid, 2026-12-09): "every round has at least 10 cards". He saw the round card after 2 or 3 swipes.
// In the app: a few words that came while a round was open (a spare word of a Too easy word, a word from Kai) waited
// as a round of their own. Now they are never a round alone while the server has a next round: the server's next
// round opens (it holds them). Only when the server has nothing more are they the round.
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
    fetchRound: jest.fn(),
    fetchRoundItems: jest.fn(),
    fetchReviewHome: jest.fn(),
    nextRound: jest.fn(),
    fetchKaiNotice: jest.fn(),
    closeWidgetCard: jest.fn(),
    swipeCard: jest.fn(),
    answerCheck: jest.fn(),
    undoSwipe: jest.fn(),
    fetchMemory: jest.fn(),
  },
}));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k), mockClear: () => kept.clear() };
});
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Your job interview', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: true });
// A server answer with the cards `from` … `from + n - 1`.
const round = (from: number, n: number, over: Partial<Round> = {}): Round => {
  const cards = Array.from({ length: n }, (_, k) => card(from + k));
  return { items: cards.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards, canContinue: true, ...over };
};
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 50))));
async function finishRound() {
  const n = getRound().items.length - getRound().index;
  for (let i = 0; i < n; i++) await fireEvent.press(await screen.findByRole('button', { name: 'Got it' }));
  await waitFor(() => expect(screen.getByTestId('round-card')).toBeOnTheScreen(), { timeout: 3000 });
}
// Two spare words were made while the round was open: the tab comes back into view and reads today's round again.
async function lateWords() {
  mockApi.fetchRoundItems.mockResolvedValue(round(100, 2));
  await act(async () => mockFocus());
  await waitFor(() => expect(getRound().rest.map((i) => i.card.id)).toEqual(['c100', 'c101']));
}

beforeEach(() => {
  jest.clearAllMocks();
  setRound([]);
  setOpenInTab(false);
  tapped.take();
  clearKaiNotice();
  (jest.requireMock('@/platform/key-store') as { mockClear(): void }).mockClear();
  jest.mocked(isIntroDone).mockResolvedValue(true);
  jest.mocked(streakToShow).mockResolvedValue({ days: 4, firstToday: false });
  mockApi.fetchRoundItems.mockResolvedValue(round(0, 3));
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: false });
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.closeWidgetCard.mockResolvedValue(undefined);
  mockApi.swipeCard.mockResolvedValue({ stage: 2, again: false } as never);
  mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 2 } as never);
  mockApi.fetchMemory.mockResolvedValue({ byStage: [], new: 0, learning: 10, mastered: 0, gapsInDays: [] } as never);
});

test('a list of 16 to 19 items is one round, not two rounds of 8', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(0, 16));
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(16));
  expect(getRound().rest).toHaveLength(0);
});

test('two words that came late are not a round of 2: the round card opens the server’s next round', async () => {
  // The server's next round holds the late words (it has 10 items).
  mockApi.nextRound.mockImplementation(async () => ({ ...round(100, 2), items: [...round(100, 2).items, ...round(200, 8).items] }));
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(3));
  await lateWords();
  await finishRound();
  // The next round is asked for while the round card shows, as when nothing waits.
  await waitFor(() => expect(mockApi.nextRound).toHaveBeenCalledTimes(1));
  await settle();
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(itemsLeft()).toBe(10));
  expect(getRound().items.slice(0, 2).map((i) => i.card.id)).toEqual(['c100', 'c101']);
  expect(getRound().rest).toHaveLength(0);
  expect(getRound().source).toBe('next');
});

test('the server has no next round: the few words that wait are the round', async () => {
  mockApi.nextRound.mockResolvedValue(round(0, 0, { canContinue: false }));
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(3));
  await lateWords();
  await finishRound();
  await settle();
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(getRound().items.map((i) => i.card.id)).toEqual(['c100', 'c101']));
  expect(itemsLeft()).toBe(2);
});

test('ten or more items that wait are still a round of their own, with no server call', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(0, 22));
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(11));
  await finishRound();
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(getRound().items[0]!.card.id).toBe('c11'));
  expect(itemsLeft()).toBe(11);
  expect(mockApi.nextRound).not.toHaveBeenCalled();
});

// A tap on the widget when no round is open: the tapped word came with today's cards that are left. With today's round
// done that was a round of 1 (the look card), and a kept round was replaced by 2 or 3 cards.
test('a word tapped on the widget with few cards behind it sits on top of the next round, not in a round of 1', async () => {
  mockApi.fetchRound.mockResolvedValue([{ ...card(9), lookOnly: true }]);
  mockApi.nextRound.mockResolvedValue(round(200, 10));
  tapped.set('c9');
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(11));
  expect(getRound().items.map((i) => i.card.id)).toEqual(['c9', ...round(200, 10).cards.map((c) => c.id)]);
  expect(getRound().source).toBe('next');
  expect(screen.getByRole('button', { name: 'Next' })).toBeOnTheScreen(); // the tapped word, a look card
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(itemsLeft()).toBe(10));
  expect(screen.queryByTestId('round-card')).toBeNull();
});

test('the tapped word with today’s cards that are left: the server’s items take their place, no word twice', async () => {
  // Today's round has c1 and c2 left; the server gives c1 as a quick check and c2 as its card, then 8 more.
  mockApi.fetchRound.mockResolvedValue([{ ...card(9), lookOnly: true }, card(1), card(2)]);
  const check = { kind: 'check' as const, card: card(1), check: { id: 'k1', cardId: 'c1', type: 'meaning' as const, prompt: 'w1', word: 'w1', options: ['a', 'b', 'c'], answer: 0, optionsIn: 'native' as const } };
  mockApi.nextRound.mockResolvedValue({ ...round(200, 8), items: [check, { kind: 'card', card: card(2) }, ...round(200, 8).items] });
  tapped.set('c9');
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(11));
  expect(getRound().items.map((i) => (i.kind === 'check' ? `check:${i.check.id}` : i.card.id)).slice(0, 4)).toEqual(['c9', 'check:k1', 'c2', 'c200']);
});

test('a tapped word with ten or more cards behind it opens as before, with no other call', async () => {
  mockApi.fetchRound.mockResolvedValue([card(9), ...round(300, 10).cards]);
  tapped.set('c9');
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(11));
  await settle();
  expect(mockApi.nextRound).not.toHaveBeenCalled();
});

test('the next round cannot be read after a tap: the tapped word and today’s cards stay', async () => {
  mockApi.fetchRound.mockResolvedValue([{ ...card(9), lookOnly: true }, card(1)]);
  mockApi.nextRound.mockRejectedValue(new Error('down'));
  tapped.set('c9');
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(2));
  await settle();
  expect(getRound().items.map((i) => i.card.id)).toEqual(['c9', 'c1']);
});
