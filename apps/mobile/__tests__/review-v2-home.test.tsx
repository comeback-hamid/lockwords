import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ReviewCard, ReviewSummary } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import type { ReviewHome, Round } from '@/review/types';

// V2 Review home (Figma R1, R1b) and All done (A9).
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('@/auth/boot', () => ({ api: { fetchRoundItems: jest.fn(), fetchReviewHome: jest.fn(), fetchSummary: jest.fn(), learnMore: jest.fn(), closeWidgetCard: jest.fn(), swipeCard: jest.fn(), undoSwipe: jest.fn(), fetchReviewRules: jest.fn(async () => ({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] })) } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Your job interview', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true });
const round = (n: number, canLearnMore = false): Round => {
  const cards = Array.from({ length: n }, (_, i) => card(i));
  return { items: cards.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore, cards };
};
const home = (over: Partial<ReviewHome> = {}): ReviewHome => ({ newCount: 10, dueCount: 4, fromDeckTitle: 'Your job interview', widgetCardOpen: false, ...over });
const summary = (today: Partial<ReviewSummary['today']> = {}): ReviewSummary => ({ day: '2026-12-02', name: 'Maya', streakDays: 1, today: { words: 0, minutes: 0, gotIt: 0, tooEasy: 0, easy: 0, hard: 0, known: 0, stages: [], ...today } });

beforeEach(() => {
  jest.clearAllMocks();
  setRound([]);
  setOpenInTab(false);
  mockApi.fetchRoundItems.mockResolvedValue(round(14));
  mockApi.fetchReviewHome.mockResolvedValue(home());
  mockApi.fetchSummary.mockResolvedValue(summary());
  mockApi.closeWidgetCard.mockResolvedValue(undefined);
});

test('loading, then one headline with two numbers, the deck, Start and the small line', async () => {
  let answer!: (r: Round) => void;
  mockApi.fetchRoundItems.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await render(<ReviewScreen />);
  expect(screen.getByText('Loading your cards…')).toBeOnTheScreen();
  await act(async () => answer(round(14)));
  await waitFor(() => expect(screen.getByRole('header', { name: '10 new words + 4 to review' })).toBeOnTheScreen());
  expect(screen.getByText('From “Your job interview”')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Start' })).toBeOnTheScreen();
  expect(screen.getByText('After today’s words the next deck starts by itself.')).toBeOnTheScreen();
  expect(screen.getByTestId('kai-canvas').props.state).toBe('reviewing');
  expect(screen.queryByText(/due today/)).toBeNull();
  expect(screen.queryByText(/min$/)).toBeNull();
  expect(screen.queryByText(/next 1,000 words/)).toBeNull(); // the plan band lives on the Decks tab
});

test('only new words, only reviews, and one new word', async () => {
  mockApi.fetchReviewHome.mockResolvedValue(home({ dueCount: 0 }));
  const first = await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByRole('header', { name: '10 new words' })).toBeOnTheScreen());
  await first.unmount();

  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 4, widgetCardOpen: false });
  const second = await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByRole('header', { name: '4 to review' })).toBeOnTheScreen());
  expect(screen.queryByText(/^From/)).toBeNull();
  await second.unmount();

  mockApi.fetchReviewHome.mockResolvedValue(home({ newCount: 1, dueCount: 2 }));
  await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByRole('header', { name: '1 new word + 2 to review' })).toBeOnTheScreen());
});

test('Start opens the round inside the tab, with the server’s items', async () => {
  await render(<ReviewScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Start' }));
  await waitFor(() => expect(screen.getByText('14 words left')).toBeOnTheScreen());
  expect(getRound().items).toHaveLength(14);
});

test('loading fails: a message and Try again', async () => {
  mockApi.fetchRoundItems.mockRejectedValueOnce(new Error('down'));
  await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByText('Could not load your cards.')).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Start' })).toBeOnTheScreen());
});

test('nothing waiting and nothing done today', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(0));
  mockApi.fetchReviewHome.mockResolvedValue(home({ newCount: 0, dueCount: 0 }));
  await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByRole('header', { name: 'Nothing to review today' })).toBeOnTheScreen());
});

describe('the widget setup card', () => {
  test('shows while the server says it is open; its button opens the widget how-to screen', async () => {
    mockApi.fetchReviewHome.mockResolvedValue(home({ widgetCardOpen: true }));
    await render(<ReviewScreen />);
    await waitFor(() => expect(screen.getByText('Put your hard words on your lock screen')).toBeOnTheScreen());
    expect(screen.getByText('It takes 1 minute.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Set up the widget' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/intro/hard-words');
  });

  test('the X hides it at once and tells the server', async () => {
    mockApi.fetchReviewHome.mockResolvedValue(home({ widgetCardOpen: true }));
    await render(<ReviewScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Close' }));
    expect(screen.queryByText('Put your hard words on your lock screen')).toBeNull();
    expect(mockApi.closeWidgetCard).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Start' })).toBeOnTheScreen();
  });

  test('not shown when the server says it is closed', async () => {
    await render(<ReviewScreen />);
    await screen.findByRole('button', { name: 'Start' });
    expect(screen.queryByText('Put your hard words on your lock screen')).toBeNull();
  });
});

describe('all done (A9)', () => {
  beforeEach(() => {
    mockApi.fetchRoundItems.mockResolvedValue(round(0, true));
    mockApi.fetchReviewHome.mockResolvedValue(home({ newCount: 0, dueCount: 0 }));
    mockApi.fetchSummary.mockResolvedValue(summary({ words: 20, minutes: 9, gotIt: 12, tooEasy: 3, easy: 12, hard: 5, known: 3, stages: [2, 2, 1] }));
  });

  test('the counts say Got it, Hard, Too easy', async () => {
    await render(<ReviewScreen />);
    await waitFor(() => expect(screen.getByRole('header', { name: 'All cards done' })).toBeOnTheScreen());
    expect(screen.getByText('20 words · 9 minutes')).toBeOnTheScreen();
    expect(screen.getByLabelText('12 got it, 5 hard, 3 too easy')).toBeOnTheScreen();
    expect(screen.getByText('GOT IT')).toBeOnTheScreen();
    expect(screen.getByText('TOO EASY')).toBeOnTheScreen();
    expect(screen.queryByText('EASY')).toBeNull();
    expect(screen.queryByText('KNOW IT')).toBeNull();
  });

  test('the counts are the server’s gotIt and tooEasy, not the V1 names', async () => {
    mockApi.fetchSummary.mockResolvedValue(summary({ words: 9, minutes: 4, easy: 0, known: 0, hard: 1, gotIt: 6, tooEasy: 2 }));
    await render(<ReviewScreen />);
    await waitFor(() => expect(screen.getByLabelText('6 got it, 1 hard, 2 too easy')).toBeOnTheScreen());
  });

  test('"Learn 5 more words" asks the server for five and opens the round with them', async () => {
    mockApi.learnMore.mockResolvedValue(round(5));
    await render(<ReviewScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Learn 5 more words' }));
    expect(mockApi.learnMore).toHaveBeenCalledWith(5);
    await waitFor(() => expect(screen.getByText('5 words left')).toBeOnTheScreen());
  });

  test('no button when the server says no more can be learned', async () => {
    mockApi.fetchRoundItems.mockResolvedValue(round(0, false));
    await render(<ReviewScreen />);
    await screen.findByRole('header', { name: 'All cards done' });
    expect(screen.queryByRole('button', { name: 'Learn 5 more words' })).toBeNull();
  });

  test('"Learn 5 more words" that fails says so and keeps the screen', async () => {
    mockApi.learnMore.mockRejectedValue(new Error('down'));
    await render(<ReviewScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Learn 5 more words' }));
    await waitFor(() => expect(screen.getByText('Could not load your cards.')).toBeOnTheScreen());
    expect(screen.getByRole('header', { name: 'All cards done' })).toBeOnTheScreen();
  });
});
