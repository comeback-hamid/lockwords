import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ReviewCard, ReviewSummary } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { clearKaiNotice } from '@/review/kai-notice';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import type { KaiNotice, ReviewHome, Round } from '@/review/types';

// V2 Review home (Figma R1, R1b) and All done (A9).
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('@/auth/boot', () => ({ api: { fetchRoundItems: jest.fn(), fetchReviewHome: jest.fn(), fetchSummary: jest.fn(), learnMore: jest.fn(), nextRound: jest.fn(), fetchKaiNotice: jest.fn(), closeWidgetCard: jest.fn(), swipeCard: jest.fn(), undoSwipe: jest.fn(), fetchReviewRules: jest.fn(async () => ({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] })) } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Your job interview', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true });
const round = (n: number, canLearnMore = false, canContinue?: boolean): Round => {
  const cards = Array.from({ length: n }, (_, i) => card(i));
  return { items: cards.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore, cards, ...(canContinue === undefined ? {} : { canContinue }) };
};
const notice: KaiNotice = { id: 'n1', kind: 'easy', step: 1, lines: [{ text: 'I feel these words are **easy** for you. Is that right?' }], options: [{ key: 'yes', text: 'Yes, too easy' }, { key: 'no', text: 'No, they’re fine' }] };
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
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  clearKaiNotice();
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
    expect(mockRouter.push).toHaveBeenCalledWith('/widget-how-to');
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
    mockApi.fetchRoundItems.mockResolvedValue(round(0, true, true));
    mockApi.fetchReviewHome.mockResolvedValue(home({ newCount: 0, dueCount: 0, canContinue: true }));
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

  // Round 2 (docs/v2/round-2.md, part 6): "Continue" replaces "Learn 5 more words".
  test('"Continue" asks the server for the next round and opens it', async () => {
    mockApi.nextRound.mockResolvedValue(round(7));
    await render(<ReviewScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Continue' }));
    expect(mockApi.nextRound).toHaveBeenCalledTimes(1);
    expect(mockApi.learnMore).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText('7 words left')).toBeOnTheScreen());
    expect(getRound().items).toHaveLength(7);
  });

  test('there is no "Learn 5 more words" button', async () => {
    await render(<ReviewScreen />);
    await screen.findByRole('button', { name: 'Continue' });
    expect(screen.queryByRole('button', { name: 'Learn 5 more words' })).toBeNull();
    expect(screen.queryByText('New words are being prepared.')).toBeNull();
  });

  test('with Continue the line says what Continue does, not that reviews come tomorrow', async () => {
    await render(<ReviewScreen />);
    await screen.findByRole('button', { name: 'Continue' });
    expect(screen.getByText('You finished this round. Continue to practice these words and learn 5 new ones.')).toBeOnTheScreen();
    expect(screen.queryByText('You reviewed every word due today. New reviews will be ready tomorrow.')).toBeNull();
  });

  test('nothing to continue with: "New words are being prepared" and no button', async () => {
    mockApi.fetchRoundItems.mockResolvedValue(round(0, false, false));
    mockApi.fetchReviewHome.mockResolvedValue(home({ newCount: 0, dueCount: 0, canContinue: false }));
    await render(<ReviewScreen />);
    await screen.findByRole('header', { name: 'All cards done' });
    expect(screen.getByText('New words are being prepared.')).toBeOnTheScreen();
    expect(screen.getByText('You reviewed every word due today. New reviews will be ready tomorrow.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  test('"Continue" that fails says so and keeps the screen', async () => {
    mockApi.nextRound.mockRejectedValue(new Error('down'));
    await render(<ReviewScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(screen.getByText('Could not load your cards.')).toBeOnTheScreen());
    expect(screen.getByRole('header', { name: 'All cards done' })).toBeOnTheScreen();
  });

  test('two fast taps on "Continue" ask once', async () => {
    let answer!: (r: Round) => void;
    mockApi.nextRound.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await render(<ReviewScreen />);
    const button = await screen.findByRole('button', { name: 'Continue' });
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(mockApi.nextRound).toHaveBeenCalledTimes(1);
    await act(async () => answer(round(5)));
  });

  // Part 7: Kai's notice is read when "All cards done" shows.
  test('Kai has a notice: a line with Kai, and a tap opens the chat with it', async () => {
    mockApi.fetchKaiNotice.mockResolvedValue(notice);
    await render(<ReviewScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Kai has something to say' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/review/kai-notice');
  });

  // The server makes the notice just after the round's last swipe is saved, so the first read can come too early.
  test('the notice is not there at the first read: the screen asks again and the line shows', async () => {
    mockApi.fetchKaiNotice.mockResolvedValueOnce(null).mockResolvedValue(notice);
    await render(<ReviewScreen />);
    await screen.findByRole('header', { name: 'All cards done' });
    expect(screen.queryByRole('button', { name: 'Kai has something to say' })).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Kai has something to say' })).toBeOnTheScreen(), { timeout: 4000 });
  });

  test('no notice: no line', async () => {
    await render(<ReviewScreen />);
    await screen.findByRole('button', { name: 'Continue' });
    expect(mockApi.fetchKaiNotice).toHaveBeenCalled();
    expect(screen.queryByText('Kai has something to say')).toBeNull();
  });
});

describe('Review home after the first round of the day (round 2, part 6)', () => {
  test('"Continue" in place of "Start": it opens the next round', async () => {
    mockApi.fetchRoundItems.mockResolvedValue(round(3));
    mockApi.fetchReviewHome.mockResolvedValue(home({ newCount: 0, dueCount: 0, canContinue: true }));
    mockApi.nextRound.mockResolvedValue(round(6));
    await render(<ReviewScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Continue' }));
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
    expect(mockApi.nextRound).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByText('6 words left')).toBeOnTheScreen());
  });

  test('"Start" stays while today’s first round waits', async () => {
    mockApi.fetchReviewHome.mockResolvedValue(home({ canContinue: true }));
    await render(<ReviewScreen />);
    expect(await screen.findByRole('button', { name: 'Start' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  test('nothing was due today, but there is a next round: "Continue"', async () => {
    mockApi.fetchRoundItems.mockResolvedValue(round(0));
    mockApi.fetchReviewHome.mockResolvedValue(home({ newCount: 0, dueCount: 0, canContinue: true }));
    await render(<ReviewScreen />);
    await screen.findByRole('header', { name: 'Nothing to review today' });
    expect(screen.getByRole('button', { name: 'Continue' })).toBeOnTheScreen();
  });
});
