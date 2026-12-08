import { act, render, screen } from '@testing-library/react-native';

import type { Deck, Plan, PlanDeck } from '@/api/client';
import DecksScreen from '@/app/(tabs)/decks';
import DeckScreen from '@/app/deck/[id]';
import { api } from '@/auth/boot';

// Batch 0 (Hamid's iPhone, 2026-12-08): on Decks "something about a deck keeps showing loading and never updates".
// The Decks tab read the plan once when it showed, and the deck page read its deck once. A deck the server was still
// making (its cards, its picture) stayed as it was until the learner left and came back. Now both ask again on their
// own while something is still being made, and stop when it is done.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: 'd1' }),
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => effect(), [effect]);
  },
}));
jest.mock('@/auth/boot', () => ({ api: { fetchKaiNotice: jest.fn(), fetchPlan: jest.fn(), startPlan: jest.fn(), fetchPlanStatus: jest.fn(), fetchDeck: jest.fn(), removeCard: jest.fn() } }));
jest.mock('@/platform/key-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => {}), deleteItemAsync: jest.fn(async () => {}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/review/speak', () => ({ sayWord: jest.fn(), loadVoice: jest.fn(() => () => {}), warmUpSpeech: jest.fn() }));

const mockApi = jest.mocked(api);
const planDeck = (over: Partial<PlanDeck> = {}): PlanDeck => ({ id: 'a', position: 0, title: 'Your job interview', titleTranslation: null, kind: 'plan', wordCount: 20, state: 'ready', stages: Array(20).fill(0), started: false, ...over });
const plan = (decks: PlanDeck[]): Plan => ({ goalWords: 1000, learnedWords: 0, sentence: 'Ready for your interview.', deckCount: decks.length, wordsPerDay: 10, decks });
// One second at a time, each in its own act: React draws each answer before the next timer runs, as on a phone.
const tick = async (ms: number) => {
  for (let left = ms; left >= 0; left -= 1000) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(left, 1000))));
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockApi.fetchKaiNotice.mockResolvedValue(null);
});
afterEach(() => jest.useRealTimers());

describe('Decks tab', () => {
  test('a deck that is being made: the tab asks again until it is ready, then shows its picture and stops', async () => {
    mockApi.fetchPlan
      .mockResolvedValueOnce(plan([planDeck({ state: 'preparing' })]))
      .mockResolvedValueOnce(plan([planDeck({ state: 'preparing' })]))
      .mockResolvedValue(plan([planDeck({ state: 'ready', pictureUrl: 'https://x.test/a.webp' })]));
    await render(<DecksScreen />);
    await tick(0);
    expect(screen.queryByTestId('deck-picture')).toBeNull();
    await tick(10_000);
    expect(screen.getByTestId('deck-picture').props.source).toEqual([{ uri: 'https://x.test/a.webp' }]);
    const calls = mockApi.fetchPlan.mock.calls.length;
    await tick(60_000);
    expect(mockApi.fetchPlan.mock.calls.length).toBe(calls); // all ready: no more asking
  });

  test('every deck ready: the tab asks once and never again by itself', async () => {
    mockApi.fetchPlan.mockResolvedValue(plan([planDeck({ pictureUrl: 'https://x.test/a.webp' })]));
    await render(<DecksScreen />);
    await tick(60_000);
    expect(mockApi.fetchPlan).toHaveBeenCalledTimes(1);
  });

  test('not for ever: a deck that stays "preparing" is asked about for a few minutes only', async () => {
    mockApi.fetchPlan.mockResolvedValue(plan([planDeck({ state: 'preparing' })]));
    await render(<DecksScreen />);
    await tick(10 * 60_000);
    const calls = mockApi.fetchPlan.mock.calls.length;
    expect(calls).toBeGreaterThan(2);
    await tick(10 * 60_000);
    expect(mockApi.fetchPlan.mock.calls.length).toBe(calls);
  });

  test('a plan the server is still making (a new account): "Making your plan…", then the plan by itself, no tap', async () => {
    mockApi.fetchPlan.mockResolvedValueOnce(null).mockResolvedValue(plan([planDeck({ pictureUrl: 'https://x.test/a.webp' })]));
    mockApi.fetchPlanStatus.mockResolvedValueOnce({ state: 'making', steps: [] }).mockResolvedValue({ state: 'ready', steps: [] });
    await render(<DecksScreen />);
    await tick(0);
    expect(screen.getByText('Making your plan…')).toBeOnTheScreen();
    expect(mockApi.startPlan).not.toHaveBeenCalled();
    await tick(5_000);
    expect(screen.getByText('Your job interview')).toBeOnTheScreen();
    expect(screen.queryByText('Making your plan…')).toBeNull();
  });

  test('no plan and nothing being made: the Make my plan button, as before', async () => {
    mockApi.fetchPlan.mockResolvedValue(null);
    mockApi.fetchPlanStatus.mockRejectedValue(new Error('no_plan'));
    await render(<DecksScreen />);
    await tick(0);
    expect(screen.getByText('Make my plan')).toBeOnTheScreen();
    expect(screen.queryByText('Making your plan…')).toBeNull();
  });
});

describe('Deck page', () => {
  const card = (ready: boolean) => ({ id: 'c0', position: 0, word: 'deadline', translation: ready ? 'fecha límite' : '', example: '', exampleTranslation: '', stage: 0, cardReady: ready });
  const deck = (state: 'preparing' | 'ready'): Deck => ({ id: 'd1', topic: 't', title: 'Talking in meetings', titleTranslation: null, reason: 'r', cefr: 'B1', kind: 'topic', wordCount: 1, status: state === 'ready' ? 'ready' : 'generating', state, cards: [card(state === 'ready')] });

  test('"Kai is making the cards" goes away by itself when the cards are made', async () => {
    mockApi.fetchDeck.mockResolvedValueOnce(deck('preparing')).mockResolvedValueOnce(deck('preparing')).mockResolvedValue(deck('ready'));
    await render(<DeckScreen />);
    await tick(0);
    expect(screen.getByText('Kai is making the cards of this deck now. Come back in a minute.')).toBeOnTheScreen();
    await tick(10_000);
    expect(screen.queryByText(/Kai is making the cards/)).toBeNull();
    expect(screen.getByText('Tap a word to see its card · swipe left to remove it')).toBeOnTheScreen();
    expect(screen.getByText('fecha límite')).toBeOnTheScreen();
    const calls = mockApi.fetchDeck.mock.calls.length;
    await tick(60_000);
    expect(mockApi.fetchDeck.mock.calls.length).toBe(calls);
  });

  test('a ready deck is read once', async () => {
    mockApi.fetchDeck.mockResolvedValue(deck('ready'));
    await render(<DeckScreen />);
    await tick(60_000);
    expect(mockApi.fetchDeck).toHaveBeenCalledTimes(1);
  });
});
