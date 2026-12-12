import { act, render, screen, waitFor } from '@testing-library/react-native';

import type { Deck, Plan, PlanDeck } from '@/api/client';
import DecksScreen from '@/app/(tabs)/decks';
import DeckScreen from '@/app/deck/[id]';
import { api } from '@/auth/boot';
import { keepDeck, keepPlan, keptDeck, keptPlan } from '@/decks/plan-cache';
import { Picture } from '@/review/flashcard';

// Build 12 feedback (Hamid, 2026-12-09):
// 105: "small loading spinners still show, for example when opening the Decks tab". The plan and the decks read before
//      show at once; the screen reads them again in the background.
// 92:  "when AI fails, the app must fall back cleanly (no broken picture box)".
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
const deck = (over: Partial<Deck> = {}): Deck => ({ id: 'd1', topic: 'job interview', title: 'Your job interview', titleTranslation: null, reason: 'r', cefr: 'B1', kind: 'topic', wordCount: 1, status: 'ready', state: 'ready', cards: [{ id: 'c0', position: 0, word: 'deadline', translation: 'fecha límite', example: 'The deadline is Friday.', exampleTranslation: 'x', stage: 0 }], ...over }) as Deck;
const never = <T,>() => new Promise<T>(() => {});

beforeEach(() => {
  jest.clearAllMocks();
  mockApi.fetchKaiNotice.mockResolvedValue(null);
});

describe('105: the Decks tab opens with no loading line', () => {
  test('nothing read before: the loading line, as before', async () => {
    mockApi.fetchPlan.mockReturnValue(never());
    await render(<DecksScreen />);
    expect(screen.getByText('Loading your plan…')).toBeOnTheScreen();
  });

  test('the plan was read ahead: it shows at once, while the new read is still on its way', async () => {
    keepPlan(plan([planDeck()]));
    mockApi.fetchPlan.mockReturnValue(never());
    await render(<DecksScreen />);
    expect(screen.queryByText('Loading your plan…')).toBeNull();
    expect(screen.getByText('Your job interview')).toBeOnTheScreen();
  });

  test('the new read replaces what was kept, and is kept for the next time', async () => {
    keepPlan(plan([planDeck()]));
    mockApi.fetchPlan.mockResolvedValue(plan([planDeck({ title: 'Small talk at work' })]));
    await render(<DecksScreen />);
    await waitFor(() => expect(screen.getByText('Small talk at work')).toBeOnTheScreen());
    expect(keptPlan()?.decks[0]?.title).toBe('Small talk at work');
  });

  test('a read that fails keeps the kept plan on screen, not an error page', async () => {
    keepPlan(plan([planDeck()]));
    mockApi.fetchPlan.mockRejectedValue(new Error('offline'));
    await render(<DecksScreen />);
    await act(async () => {});
    expect(screen.getByText('Your job interview')).toBeOnTheScreen();
  });
});

describe('105: a deck opens with no loading line', () => {
  test('the deck was read before: its words show at once', async () => {
    keepDeck(deck());
    mockApi.fetchDeck.mockReturnValue(never());
    await render(<DeckScreen />);
    expect(screen.queryByText('Loading words…')).toBeNull();
    expect(screen.getByText('deadline')).toBeOnTheScreen();
  });

  test('the read in the background brings the new words, and they are kept', async () => {
    keepDeck(deck());
    mockApi.fetchDeck.mockResolvedValue(deck({ cards: [{ ...deck().cards[0]!, word: 'follow up' }] }));
    await render(<DeckScreen />);
    await waitFor(() => expect(screen.getByText('follow up')).toBeOnTheScreen());
    expect(keptDeck('d1')?.cards[0]?.word).toBe('follow up');
  });

  test('a failed read keeps the kept words on screen', async () => {
    keepDeck(deck());
    mockApi.fetchDeck.mockRejectedValue(new Error('offline'));
    await render(<DeckScreen />);
    await act(async () => {});
    expect(screen.getByText('deadline')).toBeOnTheScreen();
    expect(screen.queryByText('Could not load the deck.')).toBeNull();
  });
});

describe('92: a card with no picture looks meant, not broken', () => {
  test("no picture: the word's plant, big, and no grey picture icon", async () => {
    await render(<Picture url={null} share="50%" stage={2} />);
    expect(screen.getByTestId('card-picture-placeholder')).toBeOnTheScreen();
    expect(screen.getByTestId('card-picture-plant', { includeHiddenElements: true })).toBeTruthy();
    // b20 (Lockwords 2.2): the circle is part of the plant's art; replaces the check of a separate circle View.
    expect(screen.getByTestId('card-picture-plant-still-young', { includeHiddenElements: true })).toBeTruthy();
  });

  test('a picture that cannot be loaded gives way to the plant', async () => {
    await render(<Picture url="https://x.test/broken.webp" share="50%" />);
    const image = screen.getByTestId('card-image', { includeHiddenElements: true });
    await act(async () => image.props.onError({ nativeEvent: { error: 'no picture' } }));
    expect(screen.queryByTestId('card-image', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('card-picture-plant', { includeHiddenElements: true })).toBeTruthy();
  });
});
