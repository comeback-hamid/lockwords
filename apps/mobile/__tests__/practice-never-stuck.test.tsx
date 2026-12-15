import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { dropAhead } from '@/practice/stream';
import { resetPractice, setPracticeMinutes, setSessionSecondsForTests } from '@/practice/session';
import { clearKaiNotice } from '@/review/kai-notice';
import { resetKeeper, setKeeperClock, setShelf, type Shelf } from '@/review/round-keeper';
import { getRound, setOpenInTab, setPhase, setRound, type SessionEnd } from '@/review/round-store';
import { resetSaves, saveSwipe } from '@/review/saver';
import type { Round, RoundItem } from '@/review/types';
import { tapped } from '@/widgets/tapped';

// A tester's phone on weak 4G (2026-12-15): calls did not fail, they hung for minutes (Android's network code has no
// time limit). After the last end card was swiped Practice showed an empty card stack; after a tap on the widget it
// showed only the growing plant. A card is never empty and a wait always ends.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('@/auth/boot', () => ({
  api: {
    fetchKaiNotice: jest.fn(), fetchRound: jest.fn(), fetchRoundItems: jest.fn(), fetchReviewHome: jest.fn(), fetchSummary: jest.fn(), fetchProfile: jest.fn(),
    nextRound: jest.fn(), swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), savePracticeTime: jest.fn(),
  },
}));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const never = <T,>() => new Promise<T>(() => {});
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false });
const asCard = (i: number): RoundItem => ({ kind: 'card', card: card(i) });
const roundOf = (items: RoundItem[]): Round => ({ items, canLearnMore: false, canContinue: true, cards: items.flatMap((i) => (i.kind === 'card' ? [i.card] : [])) });
const end: SessionEnd = { minutes: 2, extra: false, streakDays: 1, streakFrom: null, planted: [], watered: [], card: 0, celebrated: true, stamp: 's1' };
// Time goes by in steps, as on a phone: React starts the effects of a change between two steps, not at the end of them all.
const STEP_MS = 2_500;
const pass = async (ms: number) => {
  for (let gone = 0; gone <= ms; gone += STEP_MS) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(STEP_MS, ms - gone))));
};
jest.setTimeout(30_000);
const PLANT = 'Loading your cards…';

let shelf: Shelf & { text: string | null };
beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 15, 10, 24) });
  jest.clearAllMocks();
  shelf = { text: null, read: async () => shelf.text, write: async (t) => void (shelf.text = t), remove: async () => void (shelf.text = null) };
  resetKeeper();
  setShelf(shelf);
  setKeeperClock(() => new Date(2026, 11, 15, 10, 24));
  resetPractice();
  resetSaves();
  clearKaiNotice();
  dropAhead();
  tapped.take();
  if (tapped.isOpening()) tapped.doneOpening();
  setRound([]);
  setOpenInTab(false);
  // The dead connection: every call hangs.
  for (const call of Object.values(mockApi)) (call as jest.Mock).mockImplementation(never);
});
afterEach(() => jest.useRealTimers());

const openLastEndCard = async () => {
  setRound([asCard(1)], 'today', 1);
  setPhase('end', end);
  setOpenInTab(true);
  await render(<ReviewScreen />);
  await pass(0);
  expect(screen.getByTestId('end-card')).toBeOnTheScreen();
};

describe('after the last end card', () => {
  test('the stack leaves the screen at once: no empty cards under a card that flew off', async () => {
    await openLastEndCard();
    await fireEvent.press(screen.getByTestId('end-card'));
    await pass(0);
    expect(screen.queryByText('Swipe to continue')).toBeNull();
    expect(screen.getByLabelText(PLANT)).toBeOnTheScreen();
  });

  test('saves, Kai’s message and the widget question all hang: the practice more page comes within 10 seconds', async () => {
    await openLastEndCard();
    void saveSwipe('c1', 'got_it');
    await fireEvent.press(screen.getByTestId('end-card'));
    await pass(10_000);
    expect(getRound().phase).toBe('more');
    expect(screen.queryByLabelText(PLANT)).toBeNull();
  });

  test('two taps on the last card go on once', async () => {
    mockApi.fetchKaiNotice.mockResolvedValue(null);
    mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: false });
    await openLastEndCard();
    const last = screen.getByTestId('end-card');
    await fireEvent.press(last);
    await fireEvent.press(last);
    await pass(10_000);
    expect(getRound().phase).toBe('more');
    expect(mockApi.fetchReviewHome).toHaveBeenCalledTimes(1);
  });
});

test('back from Kai’s message with a widget question that hangs: the practice more page comes', async () => {
  setRound([asCard(1)], 'today', 1);
  setPhase('kaiOpen', end);
  setOpenInTab(true);
  await render(<ReviewScreen />);
  await pass(10_000);
  expect(getRound().phase).toBe('more');
});

describe('a tap on the widget whose word never comes', () => {
  test('the stack kept on the phone opens', async () => {
    shelf.text = JSON.stringify({ day: '2026-12-15', source: 'today', items: [asCard(1), asCard(2)], index: 1 });
    tapped.set('c9');
    await render(<ReviewScreen />);
    await pass(10_000);
    expect(screen.getByText('w2')).toBeOnTheScreen();
  });

  test('nothing is kept: a message and Try again, never the plant for ever', async () => {
    tapped.set('c9');
    await render(<ReviewScreen />);
    await pass(30_000);
    expect(screen.queryByLabelText(PLANT)).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  });

  test('a tapped word that comes after the wait ended changes nothing', async () => {
    shelf.text = JSON.stringify({ day: '2026-12-15', source: 'today', items: [asCard(1), asCard(2)], index: 1 });
    let late!: (cards: ReviewCard[]) => void;
    mockApi.fetchRound.mockReturnValue(new Promise((r) => (late = r)));
    tapped.set('c9');
    await render(<ReviewScreen />);
    await pass(10_000);
    await act(async () => late([card(9)]));
    await pass(0);
    expect(screen.getByText('w2')).toBeOnTheScreen();
  });
});

test('today’s cards never come: a message and Try again; Try again loads them', async () => {
  await render(<ReviewScreen />);
  await pass(1_000);
  expect(screen.getByLabelText(PLANT)).toBeOnTheScreen();
  await pass(15_000);
  expect(screen.queryByLabelText(PLANT)).toBeNull();
  mockApi.fetchRoundItems.mockResolvedValue(roundOf([asCard(1), asCard(2)]));
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await pass(0);
  expect(screen.getByText('w1')).toBeOnTheScreen();
});

describe('past the last card of the stack', () => {
  const openLastCard = async () => {
    setRound([asCard(1)], 'today');
    setOpenInTab(true);
    await render(<ReviewScreen />);
    await pass(0);
  };

  test('the swipe is saved and the next cards never come: a message and Try again', async () => {
    mockApi.swipeCard.mockResolvedValue({ id: 'c1', stage: 2, known: false, hard: false, backInDays: 3, again: false });
    await openLastCard();
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await pass(1_000);
    expect(screen.getByTestId('round-waiting')).toBeOnTheScreen();
    await pass(20_000);
    expect(screen.queryByTestId('round-waiting')).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  });

  test('the swipe itself hangs: the wait ends too', async () => {
    await openLastCard();
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await pass(21_000);
    expect(screen.queryByTestId('round-waiting')).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  });
});

test('a save that fails while the end cards show: they stay, and the word waits for the next session', async () => {
  setPracticeMinutes(2);
  setRound([asCard(1), asCard(2)], 'today');
  setOpenInTab(true);
  await render(<ReviewScreen />);
  await pass(0);
  await act(() => setSessionSecondsForTests(120));
  await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  await pass(5_000);
  expect(screen.getByTestId('end-card')).toBeOnTheScreen();
  await pass(60_000); // five tries of 10 seconds, all hanging: the swipe is given up
  expect(getRound().phase).toBe('end');
  expect(screen.getByTestId('end-card')).toBeOnTheScreen();
  expect(screen.queryByText('Could not save. Try again.')).toBeNull();
  const { items, index } = getRound();
  expect(items.slice(index).map((i) => i.card.id)).toEqual(['c1', 'c2']);
});
