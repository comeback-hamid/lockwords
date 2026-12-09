import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { isIntroDone } from '@/review/intro';
import { takeKaiStart } from '@/kai-tab/start';
import { clearKaiNotice, forgetKaiNoticeRead, loadKaiNotice, markKaiNoticeRead } from '@/review/kai-notice';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import { streakToShow } from '@/review/streak';
import type { KaiNotice, Round } from '@/review/types';
import { syncWidget } from '@/widgets/sync';
import { itemsLeft } from '../test-utils/round';

// Round 4 (docs/v2/round-4.md, part A and B1): the Review tab is always the stack. Rounds of 10 to 15, a round card at
// the end of each, then Kai's message (when Kai has one), the widget card (once a day while the widget is not set up),
// and the next round. This replaces the tests of Review home and All done (review-v2-home, review-screens).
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
  },
}));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
// The phone's key store, kept in memory (the widget card's day).
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k), mockClear: () => kept.clear() };
});
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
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
  forgetKaiNoticeRead();
  takeKaiStart();
  (jest.requireMock('@/platform/key-store') as { mockClear(): void }).mockClear();
  jest.mocked(isIntroDone).mockResolvedValue(true);
  jest.mocked(streakToShow).mockResolvedValue({ days: 4, firstToday: false });
  mockApi.fetchRoundItems.mockResolvedValue(round(2));
  mockApi.nextRound.mockImplementation(async () => round(2));
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: false });
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.closeWidgetCard.mockResolvedValue(undefined);
  mockApi.swipeCard.mockResolvedValue({ stage: 2, again: false } as never);
  mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 2 } as never);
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

// V3 batch 3 (Figma RC; Hamid's yes, 2026-12-08): "Great job!", planted · watered, "Swipe to continue" under the card.
// The streak is no longer a line on the card (the top bar has the flame); no progress bar on the round page.
test('the round card: this round’s counts; no streak line; no Undo; a tap opens the next round', async () => {
  await render(<ReviewScreen />);
  await finishRound();
  expect(screen.getByRole('header', { name: 'Great job!' })).toBeOnTheScreen();
  expect(screen.getByText('watered')).toBeOnTheScreen();
  expect(screen.queryByText(/days in a row/)).toBeNull();
  expect(screen.queryByTestId('round-progress')).toBeNull();
  expect(screen.getByText('Swipe to continue')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  expect(screen.getByTestId('round-confetti', hidden)).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c2', 'c3']));
  expect(itemsLeft()).toBe(2);
  expect(mockApi.nextRound).toHaveBeenCalledTimes(1);
});

test('the first round (full screen) moves to the tab at once: the confetti falls in the tab, not on the screen that leaves', async () => {
  setRound(round(2).items);
  const full = await render(<RoundScreen />);
  await finishRound();
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/review'));
  // Build 12 (item 97): the first round ends with the Day 1 card, and that card gets the long streak confetti.
  expect(screen.queryByTestId('round-confetti-streak', hidden)).toBeNull();
  expect(getRound().end?.celebrated).toBeFalsy();
  await full.unmount();
  await render(<RoundScreen inTab />);
  await waitFor(() => expect(screen.getByTestId('round-confetti-streak', hidden)).toBeOnTheScreen());
  expect(getRound().end?.celebrated).toBe(true);
});

test('the first round (full screen) that ends sends its hard words to the widget too (found by the e2e flow lock-widgets)', async () => {
  setRound(round(2).items);
  await render(<RoundScreen />);
  const before = jest.mocked(syncWidget).mock.calls.length;
  await finishRound();
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/review'));
  expect(jest.mocked(syncWidget).mock.calls.length).toBeGreaterThan(before);
});

// V3 (docs/product.md 7.0, Figma S1): the first round card of the day is the streak card.
test('the first round card of the day is a big celebration', async () => {
  jest.mocked(streakToShow).mockResolvedValue({ days: 7, firstToday: true });
  await render(<ReviewScreen />);
  await finishRound();
  expect(screen.getByTestId('round-confetti-streak', hidden)).toBeOnTheScreen(); // build 12 (item 97): the streak card's own, longer confetti
  expect(screen.getByTestId('streak-days')).toHaveTextContent('7');
  expect(screen.getByText('days in a row!')).toBeOnTheScreen();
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

// Build 18 (Hamid, 2026-12-09, item 114; it was: the empty stack with Kai and "Show message", then a chat page of its
// own): the learner is sent to the Kai tab, where Kai says the message in the chat. Back on Review the round goes on.
test('Kai has a message: the learner is sent to the Kai tab, no page of its own opens; back on Review the next round starts', async () => {
  await render(<ReviewScreen />);
  await finishRound();
  mockApi.fetchKaiNotice.mockResolvedValue(notice);
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/kai'));
  expect(takeKaiStart()).toBe('notice'); // the Kai tab starts with the message
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(screen.queryByRole('header', { name: 'Kai has a message for you' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Show message' })).toBeNull();
  expect(getRound().phase).toBe('kaiOpen');
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  await act(async () => mockFocus()); // the learner comes back to the Review tab
  await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c2', 'c3']));
  expect(getRound().phase).toBe('round');
});

// It was: "answered from the Decks Kai button: back on Review the message is gone and the next round starts".
test('Kai\'s question read in the Kai tab but not answered: back on Review the next round starts, and the learner is not sent again', async () => {
  const ask: KaiNotice = { ...notice, id: 'n2', part: 'ask', options: [{ key: 'yes', text: 'Yes' }, { key: 'no', text: 'No' }] };
  await render(<ReviewScreen />);
  await finishRound();
  mockApi.fetchKaiNotice.mockResolvedValue(ask); // a question stays on the server until it is answered
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/kai'));
  await act(async () => markKaiNoticeRead(ask)); // Kai said it in the Kai tab
  await act(async () => mockFocus()); // the Review tab is in view again
  await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c2', 'c3']));
  expect(getRound().phase).toBe('round');
  // The next round card: the message is read, so it waits in the Kai tab (its line on top) and Review goes on.
  await finishRound();
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c4', 'c5']));
  expect(mockRouter.navigate).toHaveBeenCalledTimes(1);
});

test('nothing more today and Kai has a message: "Show message" opens the Kai tab with it', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(0, { canContinue: false }));
  mockApi.fetchKaiNotice.mockResolvedValue(notice);
  await render(<ReviewScreen />);
  await act(async () => void (await loadKaiNotice())); // the tabs read it when they show
  await fireEvent.press(await screen.findByRole('button', { name: 'Show message' }));
  expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/kai');
  expect(takeKaiStart()).toBe('notice');
  expect(mockRouter.push).not.toHaveBeenCalled();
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
  expect(screen.getByText('All done for today.')).toBeOnTheScreen(); // V3 RC4b: a title and a line
  expect(screen.getByText('See you tomorrow.')).toBeOnTheScreen();
  expect(screen.queryByText('Swipe to continue')).toBeNull();
  await fireEvent.press(screen.getByTestId('round-card'));
  await settle();
  expect(mockApi.nextRound).not.toHaveBeenCalled();
});

test('the next words are being made: the round card says come back soon', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(1, { canContinue: false, wordsMaking: true }));
  await render(<ReviewScreen />);
  await finishRound();
  expect(screen.getByText('Kai is making your next words.')).toBeOnTheScreen(); // V3 RC4a: a title and a line
  expect(screen.getByText('Come back in a little while.')).toBeOnTheScreen();
});

test('today’s new words are used up: the round card says practice comes now', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(1, { newWordsDone: true }));
  await render(<ReviewScreen />);
  await act(async () => void (await fireEvent.press(await screen.findByRole('button', { name: 'Got it' }))));
  await waitFor(() => expect(screen.getByTestId('round-card')).toBeOnTheScreen(), { timeout: 3000 });
  // The card was reviewed (stage 1), not new: no practice line.
  expect(screen.queryByText('You learned all your new words for today. Practice more if you like.')).toBeNull();
});

// Walkthrough 2026-12-08 (#5): Sara saw "Done for today" on the card and "Swipe to practice more" under it, two exits.
// Figma V3 RC (6010:612) has one exit: the swipe (or a tap) under the card's own hint line.
test('today’s new words are used up by this round: one exit, no Done for today button', async () => {
  const fresh = { ...card(next++), stage: 0 };
  mockApi.fetchRoundItems.mockResolvedValue(round(0, { newWordsDone: true, items: [{ kind: 'card', card: fresh }], cards: [fresh] }));
  await render(<ReviewScreen />);
  await act(async () => void (await fireEvent.press(await screen.findByRole('button', { name: 'Got it' }))));
  await waitFor(() => expect(screen.getByTestId('round-card')).toBeOnTheScreen(), { timeout: 3000 });
  expect(screen.getByText('You learned all your new words for today. Practice more if you like.')).toBeOnTheScreen();
  expect(screen.queryByText('Done for today', hidden)).toBeNull();
  expect(screen.getByText('Swipe to practice more')).toBeOnTheScreen();
});

test('nothing at all today: Kai and one line, no button', async () => {
  mockApi.fetchRoundItems.mockResolvedValue(round(0, { canContinue: false, wordsMaking: true }));
  await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByRole('header', { name: 'Kai is making your next words.' })).toBeOnTheScreen());
  expect(screen.getByText('Come back in a little while.')).toBeOnTheScreen();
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
  // Asked for twice: early, when the round ends, and again on the swipe. Both fail.
  mockApi.nextRound.mockRejectedValueOnce(new Error('down')).mockRejectedValueOnce(new Error('down'));
  await finishRound();
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(screen.getByText('Could not load your cards.')).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c2', 'c3']));
});

test('while the next round loads, the tab says so: no empty card under an old "Swipe to continue" (walkthrough 2026-12-08: about 30 s)', async () => {
  await render(<ReviewScreen />);
  let give: (r: Round) => void = () => {};
  mockApi.nextRound.mockImplementationOnce(() => new Promise<Round>((r) => (give = r)));
  await finishRound();
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(screen.getByText('Loading your cards…')).toBeOnTheScreen());
  expect(screen.queryByTestId('round-card')).toBeNull();
  expect(screen.queryByText('Swipe to continue')).toBeNull();
  await act(async () => give(round(2)));
  await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c2', 'c3']));
  expect(screen.queryByText('Loading your cards…')).toBeNull();
});

test('the next round is asked for while the round card shows: the swipe on it does not wait for the server (walkthrough 2026-12-08)', async () => {
  await render(<ReviewScreen />);
  await finishRound();
  // Asked for once, as soon as the round is done, before any swipe on the round card.
  await waitFor(() => expect(mockApi.nextRound).toHaveBeenCalledTimes(1));
  await settle();
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c2', 'c3']));
  expect(mockApi.nextRound).toHaveBeenCalledTimes(1);
});

test('the next round asked for early failed: the swipe asks again', async () => {
  await render(<ReviewScreen />);
  mockApi.nextRound.mockRejectedValueOnce(new Error('down'));
  await finishRound();
  await waitFor(() => expect(mockApi.nextRound).toHaveBeenCalledTimes(1));
  await settle();
  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c2', 'c3']));
  expect(mockApi.nextRound).toHaveBeenCalledTimes(2);
  expect(screen.queryByText('Could not load your cards.')).toBeNull();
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

// Found on the simulator: the first round's quick checks of new words were counted nowhere.
// V3 batch 3 (Figma RC; Hamid's yes, 2026-12-08): the card has no practice row any more; the count is still kept.
test('every quick check of the round counts, right of all', async () => {
  const c = card(50);
  const check = { kind: 'check' as const, card: { ...c, stage: 0 }, check: { id: 'k50', cardId: 'c50', type: 'meaning' as const, prompt: 'w50', word: 'w50', options: ['right one', 'wrong one', 'other'], answer: 0, optionsIn: 'native' as const } };
  mockApi.fetchRoundItems.mockResolvedValue({ items: [{ kind: 'card', card: { ...c, stage: 0 } }, check], canLearnMore: false, cards: [c], canContinue: true } as never);
  await render(<ReviewScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Got it' }));
  await fireEvent.press(await screen.findByText('right one'));
  await fireEvent.press(screen.getByRole('button', { name: 'Go on' })); // V3 batch 0: a right answer waits for the learner
  await waitFor(() => expect(screen.getByTestId('round-card')).toBeOnTheScreen(), { timeout: 5000 });
  expect(getRound().end?.counts).toMatchObject({ practiceRight: 1, practiceTotal: 1, newWords: 1 });
  expect(screen.getByText('planted')).toBeOnTheScreen();
});

test('a round that ends sends the new hard words to the widget: the round card does not wait for a reload (found by the e2e widget flow)', async () => {
  await render(<ReviewScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(2));
  const before = jest.mocked(syncWidget).mock.calls.length;
  await finishRound();
  expect(jest.mocked(syncWidget).mock.calls.length).toBeGreaterThan(before);
});
