import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { itemsLeft } from "../test-utils/round";

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { isIntroDone } from '@/review/intro';
import { readKept, reopen, resetKeeper, reviewDayOf, setKeeperClock, setShelf, startKeeping, type Kept, type Shelf } from '@/review/round-keeper';
import { getRound, setOpenInTab, setRound, swiped } from '@/review/round-store';
import type { Round, RoundItem } from '@/review/types';

// Round 3, part B (docs/v2/round-3.md): a round left in the middle opens where it was, also after the app was closed.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('@/auth/boot', () => ({ api: { fetchRoundItems: jest.fn(), fetchReviewHome: jest.fn(), fetchSummary: jest.fn(), nextRound: jest.fn(), fetchKaiNotice: jest.fn(), swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn(async () => ({ gotItBackInDays: [], easyBackInDays: [] })) } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false });
const asCard = (i: number): RoundItem => ({ kind: 'card', card: card(i) });
const asCheck = (i: number, practice = false): RoundItem => ({ kind: 'check', card: card(i), check: { id: `k${i}`, cardId: `c${i}`, type: 'meaning', word: `w${i}`, prompt: `w${i}`, options: ['a', 'b', 'c'], answer: 0, optionsIn: 'native' }, ...(practice ? { practice: true } : {}) });
const roundOf = (items: RoundItem[]): Round => ({ items, canLearnMore: false, cards: items.flatMap((i) => (i.kind === 'card' ? [i.card] : [])) });

// A shelf that outlives a "restart" (a new render with an empty round in memory).
let stored: string | null = null;
const shelf: Shelf = { read: async () => stored, write: async (t) => void (stored = t), remove: async () => void (stored = null) };
const NOON = new Date(2026, 11, 5, 12, 0);
let now = NOON;

beforeEach(() => {
  jest.clearAllMocks();
  resetKeeper();
  setShelf(shelf);
  setKeeperClock(() => now);
  now = NOON;
  setRound([]);
  setOpenInTab(false);
  stored = null;
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 3, dueCount: 0, widgetCardOpen: false });
  mockApi.fetchSummary.mockRejectedValue(new Error('none'));
  mockApi.fetchKaiNotice.mockResolvedValue(null);
});

describe('the review day', () => {
  test('a day starts at 04:00 on the phone’s clock', () => {
    expect(reviewDayOf(new Date(2026, 11, 5, 12, 0))).toBe('2026-12-05');
    expect(reviewDayOf(new Date(2026, 11, 6, 3, 59))).toBe('2026-12-05');
    expect(reviewDayOf(new Date(2026, 11, 6, 4, 0))).toBe('2026-12-06');
  });
});

describe('reopen: the kept round made true with the server', () => {
  const kept = (items: RoundItem[], index: number): Kept => ({ day: '2026-12-05', source: 'today', items, index });
  // Round 4 (A1): words made meanwhile wait for the next round; the round on screen keeps its size.
  test('done items stay; items the server no longer has are left out; new words wait for the next round', () => {
    const open = reopen(kept([asCard(1), asCard(2), asCard(3), asCheck(3), asCard(4)], 2), roundOf([asCard(3), asCard(4), asCard(9)]));
    expect(open?.index).toBe(2);
    // c3 and c4 are still there; the check of c3 is gone (answered on another phone); c9 is new.
    expect(open?.items.map((i) => (i.kind === 'card' ? i.card.id : `check:${i.check.id}`))).toEqual(['c1', 'c2', 'c3', 'c4']);
    expect(open?.rest.map((i) => (i.kind === 'card' ? i.card.id : i.check.id))).toEqual(['c9']);
  });
  test('an item to do comes as the server sends it now', () => {
    const fresh = { ...card(3), word: 'new look' };
    const open = reopen(kept([asCard(1), asCard(3)], 1), roundOf([{ kind: 'card', card: fresh }]));
    expect(open?.items[1]).toEqual({ kind: 'card', card: fresh });
  });
  test('nothing left that the server still has: nothing to open', () => {
    expect(reopen(kept([asCard(1), asCard(2)], 1), roundOf([asCard(7)]))).toBeNull();
    expect(reopen(kept([asCard(1)], 1), roundOf([asCard(1)]))).toBeNull();
  });
});

describe('keeping the round on the phone', () => {
  test('kept while open in the tab, forgotten when it ends', async () => {
    startKeeping();
    setRound([asCard(1), asCard(2)]);
    setOpenInTab(true);
    swiped();
    const kept = await readKept();
    expect(kept).toMatchObject({ day: '2026-12-05', source: 'today', index: 1 });
    expect(kept?.items).toHaveLength(2);
    swiped(); // the last item
    expect(await readKept()).toBeNull();
  });
  test('a "Continue" round says where it came from', async () => {
    startKeeping();
    setRound([asCheck(1, true), asCard(2)], 'next');
    setOpenInTab(true);
    expect((await readKept())?.source).toBe('next');
  });
  test('the next review day forgets yesterday’s round', async () => {
    startKeeping();
    setRound([asCard(1), asCard(2)]);
    setOpenInTab(true);
    now = new Date(2026, 11, 6, 5, 0);
    expect(await readKept()).toBeNull();
    expect(stored).toBeNull();
  });
  test('emptied (Delete account): forgotten', async () => {
    startKeeping();
    setRound([asCard(1), asCard(2)]);
    setOpenInTab(true);
    setRound([]);
    expect(await readKept()).toBeNull();
  });
});

describe('the Review tab after a restart', () => {
  // The round of the day before the "restart": 2 words and a check done, 3 items to do.
  const before = [asCard(1), asCheck(1), asCard(2), asCard(3), asCheck(3), asCard(4)];
  const keep = (index: number, source: 'today' | 'next' = 'today') => (stored = JSON.stringify({ day: '2026-12-05', source, items: before, index }));

  test('opens straight on the next item, with the counter of what is left; no Start screen', async () => {
    keep(3);
    mockApi.fetchRoundItems.mockResolvedValue(roundOf([asCard(3), asCheck(3), asCard(4)]));
    await render(<ReviewScreen />);
    await waitFor(() => expect(itemsLeft()).toBe(3));
    expect(screen.getByText('w3')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
    expect(getRound().index).toBe(3);
    // b20 (Tests replaced): with 3 items left the stream asks the server's next answer ahead (it was: never asked).
    expect(mockApi.nextRound).toHaveBeenCalledTimes(1);
    expect(getRound().items).toHaveLength(before.length);
  });

  // b20 (Tests replaced: "a new word waits for the next round"): no rounds; a new word joins the end of the stream.
  test('a word gone on the server is left out; a new word joins the end of the stream', async () => {
    keep(3);
    mockApi.fetchRoundItems.mockResolvedValue(roundOf([asCard(4), asCard(3), asCard(8)]));
    await render(<ReviewScreen />);
    await waitFor(() => expect(itemsLeft()).toBe(3));
    expect(getRound().items.slice(3).map((i) => (i.kind === 'card' ? i.card.id : i.check.id))).toEqual(['c3', 'c4', 'c8']);
  });

  // Build 18 (item 114): the learner was sent to the Kai tab for Kai's message and the app was closed there. Kai's
  // message is not a screen of the Review tab any more. b20 (Tests replaced: "the same round card again"): the end
  // cards were seen, so the tab opens on the practice more page.
  test.each(['kaiOpen', 'kai'] as const)('left while Kai\'s message was open (%s): the practice more page', async (phase) => {
    const end = { minutes: 4, extra: false, streakDays: null, streakFrom: null, planted: [], watered: [], card: 0, celebrated: true, stamp: '1' };
    stored = JSON.stringify({ day: '2026-12-05', source: 'today', items: before, index: before.length, phase, end });
    await render(<ReviewScreen />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Practice for 3 more minutes' })).toBeOnTheScreen());
    expect(getRound().phase).toBe('more');
    expect(screen.queryByText('Kai has a message for you')).toBeNull();
    expect(mockApi.fetchRoundItems).not.toHaveBeenCalled();
  });

  test('a "Continue" round is read again from Continue, which gives the open round back', async () => {
    keep(3, 'next');
    mockApi.nextRound.mockResolvedValue(roundOf([asCard(3), asCheck(3), asCard(4)]));
    await render(<ReviewScreen />);
    await waitFor(() => expect(itemsLeft()).toBe(3));
    // b20: once to read the open round again, once more to ask the stream's next answer ahead (3 items left).
    expect(mockApi.nextRound).toHaveBeenCalledTimes(2);
    expect(getRound().items).toHaveLength(before.length);
  });

  // Round 4 (A1): "as usual" is a new round on the stack, no Start screen.
  test('the kept round has nothing the server still has: a new round as usual', async () => {
    keep(3);
    mockApi.fetchRoundItems.mockResolvedValue(roundOf([asCard(7), asCard(8), asCard(9)]));
    await render(<ReviewScreen />);
    await waitFor(() => expect(getRound().cards.map((c) => c.id)).toEqual(['c7', 'c8', 'c9']));
    expect(itemsLeft()).toBe(3);
  });

  // Tab loading fix (2026-12-14; Tests replaced: "no connection: Review home says so, as before"): the kept stack
  // shows at once and stays when the server cannot be read; the error shows only with nothing kept.
  test('no connection: the kept stack stays on screen', async () => {
    keep(3);
    mockApi.fetchRoundItems.mockRejectedValue(new Error('down'));
    await render(<ReviewScreen />);
    await waitFor(() => expect(screen.getByText('w3')).toBeOnTheScreen());
    await act(async () => {});
    expect(getRound().index).toBe(3);
    expect(screen.queryByText('Could not load your cards.')).toBeNull();
  });
  test('no connection and nothing kept: Review home says so, as before', async () => {
    mockApi.fetchRoundItems.mockRejectedValue(new Error('down'));
    await render(<ReviewScreen />);
    await waitFor(() => expect(screen.getByText('Could not load your cards.')).toBeOnTheScreen());
  });

  test('before the first round is finished (the onboarding practice) nothing is reopened', async () => {
    jest.mocked(isIntroDone).mockResolvedValue(false);
    keep(3);
    mockApi.fetchRoundItems.mockResolvedValue(roundOf([asCard(3), asCheck(3), asCard(4)]));
    await render(<ReviewScreen />);
    // Round 4 (A1): no start screen; the onboarding practice opens full screen from the first item.
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/review/round'));
    expect(getRound().index).toBe(0);
    jest.mocked(isIntroDone).mockResolvedValue(true);
  });

  test('a round started here is kept, and a swipe moves the kept place on', async () => {
    mockApi.fetchRoundItems.mockResolvedValue(roundOf([asCard(1), asCard(2), asCard(3)]));
    mockApi.swipeCard.mockResolvedValue({ stage: 2, again: false } as never);
    await render(<ReviewScreen />);
    await waitFor(() => expect(itemsLeft()).toBe(3)); // round 4 (A1): no Start button
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await act(async () => {});
    expect((await readKept())?.index).toBe(1);
  });
});
