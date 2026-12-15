import { act, render, screen, waitFor } from '@testing-library/react-native';

import type { Plan, PlanDeck, ReviewCard } from '@/api/client';
import DecksScreen from '@/app/(tabs)/decks';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { forgetPlan, keepPlan, keptPlan, loadKeptPlan, preloadPlan, setPlanShelf } from '@/decks/plan-cache';
import { resetKeeper, setKeeperClock, setShelf, type Shelf } from '@/review/round-keeper';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import type { Round, RoundItem } from '@/review/types';

// Testers saw "Loading" when they opened Practice or My plan (Hamid, 2026-12-14). The server answers in 50–150 ms;
// the waits came from the app: calls made one after another, and what the phone already had not shown.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('@/auth/boot', () => ({
  api: {
    fetchPlan: jest.fn(), fetchDeck: jest.fn(), fetchPlanStatus: jest.fn(), fetchKaiNotice: jest.fn(),
    fetchRoundItems: jest.fn(), fetchReviewHome: jest.fn(), fetchSummary: jest.fn(), nextRound: jest.fn(), swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(),
    fetchReviewRules: jest.fn(async () => ({ gotItBackInDays: [], easyBackInDays: [] })),
  },
}));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const never = <T,>() => new Promise<T>(() => {});
const shelfOf = (): Shelf & { text: string | null } => {
  const s = { text: null as string | null, read: async () => s.text, write: async (t: string) => void (s.text = t), remove: async () => void (s.text = null) };
  return s;
};
const deck = (id: string, title: string): PlanDeck => ({ id, position: 0, title, titleTranslation: null, kind: 'plan', wordCount: 20, state: 'ready', stages: Array(20).fill(0), started: false });
const plan = (): Plan => ({ goalWords: 1000, learnedWords: 40, sentence: 'Ready by June.', deckCount: 2, wordsPerDay: 10, decks: [deck('a', 'Food and eating out'), { ...deck('b', 'Travel problems'), position: 1 }] });
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false });
const asCard = (i: number): RoundItem => ({ kind: 'card', card: card(i) });
const roundOf = (items: RoundItem[]): Round => ({ items, canLearnMore: false, canContinue: true, cards: items.flatMap((i) => (i.kind === 'card' ? [i.card] : [])) });

let planShelf: ReturnType<typeof shelfOf>;
let roundShelf: ReturnType<typeof shelfOf>;
beforeEach(async () => {
  jest.clearAllMocks();
  planShelf = shelfOf();
  setPlanShelf(planShelf);
  forgetPlan();
  await new Promise((r) => setTimeout(r, 0)); // the file's removal is done
  roundShelf = shelfOf();
  resetKeeper();
  setShelf(roundShelf);
  setKeeperClock(() => new Date(2026, 11, 14, 12, 0));
  setRound([]);
  setOpenInTab(false);
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: false });
  mockApi.fetchDeck.mockImplementation(never);
});

describe('My plan: the plan is kept on the phone, so a new start of the app shows it at once', () => {
  test('a plan that was read is written to the phone, and read back after a restart', async () => {
    mockApi.fetchPlan.mockResolvedValue(plan());
    mockApi.fetchDeck.mockRejectedValue(new Error('not needed here'));
    await preloadPlan(api);
    await new Promise((r) => setTimeout(r, 0));
    expect(planShelf.text).not.toBeNull();
    // A "restart": nothing in memory, the file is still there.
    const file = planShelf.text;
    forgetPlan();
    planShelf.text = file;
    expect(keptPlan()).toBeUndefined();
    await loadKeptPlan();
    expect(keptPlan()?.decks.map((d) => d.title)).toEqual(['Food and eating out', 'Travel problems']);
  });

  test('Delete account and a switch of learner forget the file too', async () => {
    keepPlan(plan());
    await act(async () => {});
    expect(planShelf.text).not.toBeNull();
    forgetPlan();
    await act(async () => {});
    expect(planShelf.text).toBeNull();
  });

  test('a damaged file is no plan, never a crash', async () => {
    planShelf.text = '{not json';
    await loadKeptPlan();
    expect(keptPlan()).toBeUndefined();
  });

  test('after a restart the tab draws the kept plan while the server is still asked', async () => {
    planShelf.text = JSON.stringify(plan());
    mockApi.fetchPlan.mockImplementation(never);
    await render(<DecksScreen />);
    await waitFor(() => expect(screen.getByText('Food and eating out')).toBeOnTheScreen());
    expect(screen.queryByLabelText('Loading your plan…')).toBeNull();
  });
});

describe('Practice: the stack opens without waiting for calls in a row', () => {
  test('a round kept on the phone shows at once; the server read comes after', async () => {
    roundShelf.text = JSON.stringify({ day: '2026-12-14', source: 'today', items: [asCard(1), asCard(2), asCard(3)], index: 1 });
    mockApi.fetchSummary.mockImplementation(never);
    mockApi.fetchRoundItems.mockImplementation(never);
    await render(<ReviewScreen />);
    await waitFor(() => expect(screen.getByText('w2')).toBeOnTheScreen());
    expect(getRound().index).toBe(1);
  });

  test('the server read later makes the kept stack true (a word gone on the server leaves)', async () => {
    roundShelf.text = JSON.stringify({ day: '2026-12-14', source: 'today', items: [asCard(1), asCard(2), asCard(3), asCard(4)], index: 1 });
    mockApi.fetchSummary.mockImplementation(never);
    let answer!: (r: Round) => void;
    mockApi.fetchRoundItems.mockReturnValue(new Promise((r) => (answer = r)));
    mockApi.nextRound.mockImplementation(never);
    await render(<ReviewScreen />);
    await waitFor(() => expect(screen.getByText('w2')).toBeOnTheScreen());
    await act(async () => answer(roundOf([asCard(2), asCard(4), asCard(9)])));
    await waitFor(() => expect(getRound().items.map((i) => i.card.id)).toEqual(['c1', 'c2', 'c4', 'c9']));
    expect(getRound().index).toBe(1);
  });

  test('today’s round is asked at once, not after the day’s practice time', async () => {
    mockApi.fetchSummary.mockImplementation(never);
    mockApi.fetchRoundItems.mockResolvedValue(roundOf([asCard(1), asCard(2)]));
    await render(<ReviewScreen />);
    await waitFor(() => expect(screen.getByText('w1')).toBeOnTheScreen());
  });
});
