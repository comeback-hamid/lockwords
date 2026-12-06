import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { itemsLeft } from "../test-utils/round";

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { isIntroDone } from '@/review/intro';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import { firstFromUrl, tapped } from '@/widgets/tapped';

// A tap on the widget opens Review, inside the round, with that word as the first card (Hamid, 2026-11-25).
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('@/auth/boot', () => ({ api: { fetchRound: jest.fn(), fetchRoundItems: jest.fn(), fetchReviewHome: jest.fn(), fetchSummary: jest.fn(), swipeCard: jest.fn(), undoSwipe: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (i: number, word: string, over: Partial<ReviewCard> = {}): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Ordering food', word, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: true, ...over });
const usual = [card(1, 'el mesero'), card(2, 'la propina')];
// The tapped word's load ends outside React's own turn: give the screen a moment to take it in.
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 50))));

beforeEach(() => {
  jest.clearAllMocks();
  // V2: the tab reads the round as items and Review home's two numbers. Here both follow the cards of `fetchRound`.
  mockApi.fetchRoundItems.mockImplementation(async () => {
    const cards = await mockApi.fetchRound();
    return { items: cards.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards };
  });
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: false });
  setRound([]);
  setOpenInTab(false);
  tapped.take();
  jest.mocked(isIntroDone).mockResolvedValue(true);
  mockApi.fetchSummary.mockResolvedValue({ day: '2026-11-25', name: null, streakDays: 0, today: { words: 0, minutes: 0, gotIt: 0, tooEasy: 0, easy: 0, hard: 0, known: 0, stages: [] } });
  mockApi.fetchRound.mockImplementation(async (_deckId?: string, first?: string) => (first === 'c9' ? [card(9, 'la cuenta', { lookOnly: true }), ...usual] : first === 'c2' ? [usual[1]!, usual[0]!] : usual));
});

test('the address of a widget tap gives the word’s id', () => {
  expect(firstFromUrl('lockwords://review?first=abc-1')).toBe('abc-1');
  expect(firstFromUrl('lockwords://review')).toBeNull();
  expect(firstFromUrl('lockwords://deck/1?first=x')).toBeNull();
  expect(firstFromUrl(null)).toBeNull();
});

test('a tapped word that is due today: the round opens at once with that word on top, no start screen', async () => {
  tapped.set('c2');
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(2));
  expect(mockApi.fetchRound).toHaveBeenCalledWith(undefined, 'c2');
  expect(getRound().cards.map((c) => c.id)).toEqual(['c2', 'c1']);
  expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Hard' })).toBeOnTheScreen(); // a normal card
  expect(tapped.take()).toBeNull(); // used once
});

test('a tapped word that is not due today is a look card: Next, no swipe buttons, nothing saved', async () => {
  tapped.set('c9');
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(3));
  expect(screen.getByRole('button', { name: 'Next' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Hard' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Got it' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Too easy' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(itemsLeft()).toBe(2));
  expect(mockApi.swipeCard).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Hard' })).toBeOnTheScreen(); // the next card is a normal one
});

// Round 4 (A1): the tab is always the stack, so the round is open with no Start button.
test('a tap while a round is open puts the word on top of that round', async () => {
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(2));
  await act(async () => tapped.set('c9'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeOnTheScreen());
  expect(getRound().cards.map((c) => c.id)).toEqual(['c9', 'c1', 'c2']);
});

test('the round cannot be loaded after a tap: the tab’s own error shows', async () => {
  mockApi.fetchRound.mockRejectedValue(new Error('down'));
  tapped.set('c2');
  await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByText('Could not load your cards.')).toBeOnTheScreen());
});

test('the tab’s screen is built again while the tapped word loads (as iOS does on a widget tap): the new screen shows the round', async () => {
  let answer!: (c: ReviewCard[]) => void;
  mockApi.fetchRound.mockImplementation((_deckId?: string, first?: string) => (first ? new Promise((resolve) => (answer = resolve)) : Promise.resolve(usual)));
  tapped.set('c9');
  const view = await render(<ReviewScreen key="first" />);
  await waitFor(() => expect(mockApi.fetchRound).toHaveBeenCalledWith(undefined, 'c9'));
  await view.rerender(<ReviewScreen key="again" />); // a new key: the old copy is thrown away, a new one is built
  await act(async () => answer([card(9, 'la cuenta', { lookOnly: true }), ...usual]));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeOnTheScreen());
  expect(itemsLeft()).toBe(3);
});

// Found in review, 2026-11-25.
test('a bad address does not throw', () => {
  expect(firstFromUrl('lockwords://review?first=%E0%A4%A')).toBeNull();
});

// Round 4 (A1): "as it is" is the stack of today's round.
test('a tapped word that was removed: the Review tab opens as it is, with today’s round', async () => {
  tapped.set('gone'); // the server answers the usual round, without that card
  await render(<ReviewScreen />);
  await settle();
  await waitFor(() => expect(itemsLeft()).toBe(2));
  expect(getRound().cards.map((c) => c.id)).toEqual(['c1', 'c2']);
});

// Round 4 (A1): with no start screen, the onboarding practice opens full screen again.
test('before the first round is finished a widget tap changes nothing: the onboarding practice opens again', async () => {
  jest.mocked(isIntroDone).mockResolvedValue(false);
  tapped.set('c2');
  await render(<ReviewScreen />);
  await settle();
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/review/round'));
  expect(mockApi.fetchRound).not.toHaveBeenCalledWith(undefined, 'c2');
});

test('the screen is built again while the tapped word loads, and the load fails: the new screen shows the tab’s error', async () => {
  let fail!: (e: Error) => void;
  mockApi.fetchRound.mockImplementation((_deckId?: string, first?: string) => (first ? new Promise((_resolve, reject) => (fail = reject)) : Promise.reject(new Error('down'))));
  tapped.set('c9');
  const view = await render(<ReviewScreen key="first" />);
  await waitFor(() => expect(mockApi.fetchRound).toHaveBeenCalledWith(undefined, 'c9'));
  await view.rerender(<ReviewScreen key="again" />);
  expect(screen.getByText('Loading your cards…')).toBeOnTheScreen();
  await act(async () => fail(new Error('down')));
  await settle();
  await waitFor(() => expect(screen.getByText('Could not load your cards.')).toBeOnTheScreen());
});
