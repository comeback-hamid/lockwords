import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { takeKaiStart } from '@/kai-tab/start';
import { resetPractice, setPracticeMinutes, setSessionSecondsForTests } from '@/practice/session';
import { isIntroDone } from '@/review/intro';
import { clearKaiNotice, forgetKaiNoticeRead, loadKaiNotice, markKaiNoticeRead } from '@/review/kai-notice';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import type { KaiNotice, Round } from '@/review/types';
import { syncWidget } from '@/widgets/sync';
import { itemsLeft } from '../test-utils/round';

// b20-practice-minutes, app part 2B: the Practice tab around the stream (specs/review/mobile). It replaced the round 4
// tests of review-r4-tab.test.tsx (rounds of 10 to 15 and a round card after each): the stack opens by itself with the
// whole list, the next answer joins when it runs out, and after the goal come the end cards, Kai's message (when Kai has
// one), the widget card (once a day while the widget is not set up) and the practice more page.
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
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k), mockClear: () => kept.clear() };
});
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
let next = 0;
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Your job interview', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, planted: true, canUseIt: true });
const round = (n: number, over: Partial<Round> = {}): Round => {
  const cards = Array.from({ length: n }, () => card(next++));
  return { items: cards.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards, canContinue: true, ...over };
};
const notice: KaiNotice = { id: 'n1', kind: 'easy', step: 1, part: 'tell', lines: [{ text: 'These words look easy for you.' }], options: [{ key: 'ok', text: 'OK 👍' }] };
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 50))));
const gotIt = async () => fireEvent.press(await screen.findByRole('button', { name: 'Got it' }));
const more = () => screen.findByRole('button', { name: 'Practice for 4 more minutes' }, { timeout: 3000 });
// The minutes are reached while a card shows; its swipe brings the end cards; taps go through them.
async function reachGoalAndEnd() {
  await screen.findByRole('button', { name: 'Got it' });
  await act(() => setSessionSecondsForTests(240));
  await gotIt();
  for (let i = 0; i < 3 && getRound().phase === 'end'; i++) {
    await fireEvent.press(await screen.findByTestId('end-card', {}, { timeout: 3000 }));
    await settle();
  }
}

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

// Replaces "loading, then the stack opens by itself: a long list is cut into rounds of 10 to 15".
test('loading, then the stack opens by itself with the whole list and the clock; no Start, no "words left"', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(31));
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(31));
  expect(screen.getByTestId('practice-clock')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  expect(screen.queryByText(/words? left/)).toBeNull();
});

// Replaces "Kai has a message: … back on Review the next round starts".
test('Kai has a message: after the end cards the learner is sent to the Kai tab; back on Review the practice more page', async () => {
  await render(<ReviewScreen />);
  mockApi.fetchKaiNotice.mockResolvedValue(notice);
  await reachGoalAndEnd();
  await waitFor(() => expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/kai'));
  expect(takeKaiStart()).toBe('notice');
  expect(screen.queryByRole('button', { name: 'Show message' })).toBeNull();
  expect(getRound().phase).toBe('kaiOpen');
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  await act(async () => mockFocus()); // the learner comes back to the Review tab
  expect(await more()).toBeOnTheScreen();
  expect(getRound().phase).toBe('more');
});

// Replaces "Kai's question read in the Kai tab but not answered: back on Review the next round starts …".
test('Kai’s question read in the Kai tab but not answered: back on Review the more page, and the learner is not sent again', async () => {
  const ask: KaiNotice = { ...notice, id: 'n2', part: 'ask', options: [{ key: 'yes', text: 'Yes' }, { key: 'no', text: 'No' }] };
  await render(<ReviewScreen />);
  mockApi.fetchKaiNotice.mockResolvedValue(ask); // a question stays on the server until it is answered
  await reachGoalAndEnd();
  await waitFor(() => expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/kai'));
  await act(async () => markKaiNoticeRead(ask)); // Kai said it in the Kai tab
  await act(async () => mockFocus());
  await fireEvent.press(await more());
  expect(getRound().phase).toBe('round');
  // The next goal: the message is read, so it waits in the Kai tab and Review goes on to the more page.
  await reachGoalAndEnd();
  expect(await more()).toBeOnTheScreen();
  expect(mockRouter.navigate).toHaveBeenCalledTimes(1);
});

test('nothing more today and Kai has a message: "Show message" opens the Kai tab with it', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(0, { canContinue: false }));
  mockApi.fetchKaiNotice.mockResolvedValue(notice);
  await render(<ReviewScreen />);
  await act(async () => void (await loadKaiNotice()));
  await fireEvent.press(await screen.findByRole('button', { name: 'Show message' }));
  expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/kai');
  expect(takeKaiStart()).toBe('notice');
  expect(mockRouter.push).not.toHaveBeenCalled();
});

// Replaces "the widget card shows after a round while the widget is not set up, once a day; X starts the next round".
test('the widget card shows after the end cards while the widget is not set up, once a day; X opens the more page', async () => {
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: true });
  await render(<ReviewScreen />);
  await reachGoalAndEnd();
  await waitFor(() => expect(screen.getByTestId('widget-card')).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(mockApi.closeWidgetCard).toHaveBeenCalled();
  await fireEvent.press(await more());
  // The next goal: the card was shown today already.
  await reachGoalAndEnd();
  expect(await more()).toBeOnTheScreen();
  expect(screen.queryByTestId('widget-card')).toBeNull();
});

// Replaces "nothing more today: the round card says so and cannot be swiped on".
test('the stream runs out and nothing more comes today: "All done for today." with the day’s numbers', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(1, { canContinue: false }));
  mockApi.nextRound.mockResolvedValue(round(0, { canContinue: false }));
  await render(<ReviewScreen />);
  await gotIt();
  await waitFor(() => expect(screen.getByRole('header', { name: 'All done for today.' })).toBeOnTheScreen(), { timeout: 3000 });
  expect(screen.getByText('See you tomorrow.')).toBeOnTheScreen();
  await waitFor(() => expect(screen.getByTestId('day-watered-count', { includeHiddenElements: true })).toHaveTextContent('2'));
  expect(screen.queryByTestId('review-round')).toBeNull();
});

test('nothing at all today: Kai and one line, no button', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(0, { canContinue: false, wordsMaking: true }));
  await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByRole('header', { name: 'Kai is making your next words.' })).toBeOnTheScreen());
  expect(screen.getByText('Come back in a little while.')).toBeOnTheScreen();
  expect(screen.queryByRole('button')).toBeNull();
});

test('nothing today but a next answer: it opens on the stack', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(0));
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(6));
  expect(mockApi.nextRound).toHaveBeenCalledTimes(1);
});

// Replaces "the next round cannot be loaded: Try again".
test('the next answer cannot be loaded: Try again loads the stack again', async () => {
  mockApi.fetchRoundItems.mockResolvedValueOnce(round(1));
  mockApi.nextRound.mockRejectedValue(new Error('down'));
  await render(<ReviewScreen />);
  await gotIt();
  await waitFor(() => expect(screen.getByText('Could not load your cards.')).toBeOnTheScreen(), { timeout: 3000 });
  mockApi.nextRound.mockImplementation(async () => round(6));
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(itemsLeft()).toBe(6));
});

// Replaces "the next round is asked for while the round card shows: the swipe on it does not wait for the server".
test('the next answer is asked ahead with 3 cards left: the card after the last one shows with no wait', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(4));
  await render(<ReviewScreen />);
  await gotIt();
  await waitFor(() => expect(mockApi.nextRound).toHaveBeenCalledTimes(1));
  for (let i = 0; i < 3; i++) await gotIt();
  await waitFor(() => expect(getRound().items[getRound().index]?.card.word).toBe('w10')); // beforeEach made c0 to c5, this list c6 to c9
  expect(mockApi.nextRound).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Loading your cards…')).toBeNull();
});

test('loading fails: a message and Try again', async () => {
  mockApi.fetchRoundItems.mockRejectedValueOnce(new Error('down'));
  await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByText('Could not load your cards.')).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(itemsLeft()).toBe(6));
});

test('the very first round (the onboarding practice) opens full screen, with no tab bar', async () => {
  jest.mocked(isIntroDone).mockResolvedValue(false);
  await render(<ReviewScreen />);
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/review/round'));
});

// Replaces "every quick check of the round counts, right of all": the session's log keeps every answer.
test('a quick check answered in the stream is kept in the session’s log', async () => {
  const c = card(50);
  const check = { kind: 'check' as const, card: { ...c, stage: 0 }, check: { id: 'k50', cardId: 'c50', type: 'meaning' as const, prompt: 'w50', word: 'w50', options: ['right one', 'wrong one', 'other'], answer: 0, optionsIn: 'native' as const } };
  mockApi.fetchRoundItems.mockResolvedValue({ items: [{ kind: 'card', card: { ...c, stage: 0, planted: false } }, check, ...round(3).items], canLearnMore: false, cards: [c], canContinue: true } as never);
  await render(<ReviewScreen />);
  await gotIt();
  await fireEvent.press(await screen.findByText('right one'));
  await waitFor(() => expect(getRound().log.map((d) => d.kind)).toEqual(['new', 'practice']));
  expect(getRound().log[1]).toMatchObject({ right: true, cardId: 'c50' });
});

// Replaces "a round that ends sends the new hard words to the widget" and "the first round card of the day is a big
// celebration".
test('a used-up server answer sends the new hard words to the widget; the day’s first goal gets the streak confetti', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(1));
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(1));
  const before = jest.mocked(syncWidget).mock.calls.length;
  await gotIt();
  await waitFor(() => expect(jest.mocked(syncWidget).mock.calls.length).toBeGreaterThan(before));
  await screen.findByRole('button', { name: 'Got it' });
  await act(() => setSessionSecondsForTests(240));
  await gotIt();
  await waitFor(() => expect(screen.getByTestId('round-confetti-streak', { includeHiddenElements: true })).toBeTruthy(), { timeout: 3000 });
  expect(screen.getByText('5 days in a row')).toBeOnTheScreen();
});

// An update while the old round card was open: the file kept by the older build has no end cards to show.
test('a round card kept by an older build opens as the practice more page, not a broken end card', async () => {
  const { setShelf } = jest.requireActual('@/review/round-keeper') as typeof import('@/review/round-keeper');
  const old = { day: '2026-12-12', source: 'today', items: round(2).items, index: 2, phase: 'end', end: { counts: { newWords: 2, reviewed: 0, practiceRight: 0, practiceTotal: 0 }, kind: 'more', streakDays: null, big: false, bigStreak: false, practiceLine: false, celebrated: true } };
  let text: string | null = JSON.stringify(old);
  setShelf({ read: async () => text, write: async (t) => void (text = t), remove: async () => void (text = null) });
  const { setKeeperClock } = jest.requireActual('@/review/round-keeper') as typeof import('@/review/round-keeper');
  setKeeperClock(() => new Date(2026, 11, 12, 12, 0));
  await render(<ReviewScreen />);
  expect(await more()).toBeOnTheScreen();
  expect(screen.queryByTestId('end-card')).toBeNull();
});
