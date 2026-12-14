import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { setClient } from '@/analytics';
import type { Deck, Plan, PlanDeck } from '@/api/client';
import DecksScreen from '@/app/(tabs)/decks';
import DeckScreen from '@/app/deck/[id]';
import { api } from '@/auth/boot';
import { forgetPlan } from '@/decks/plan-cache';
import { PracticeButton } from '@/decks/practice-button';
import { layout, space } from '@/theme/theme';

// b20-practice-tab-names (Hamid, 2026-12-12): learners looked for a practice button inside a deck. A floating
// Practice button on My plan and on a deck page opens the Practice tab (the route stays /review).
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: 'd1' }),
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => effect(), [effect]);
  },
}));
jest.mock('@/auth/boot', () => ({ api: { fetchKaiNotice: jest.fn(), fetchPlan: jest.fn(), fetchPlanStatus: jest.fn(), fetchDeck: jest.fn(), removeCard: jest.fn() } }));
jest.mock('@/review/speak', () => ({ sayWord: jest.fn(), loadVoice: jest.fn(() => () => {}), warmUpSpeech: jest.fn() }));
const mockStore = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => void mockStore.set(key, value)),
  deleteItemAsync: jest.fn(async (key: string) => void mockStore.delete(key)),
}));
const BOTTOM_INSET = 34;
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const events: [string, unknown][] = [];
const planDeck = (id: string, over: Partial<PlanDeck> = {}): PlanDeck => ({ id, position: 0, title: `Deck ${id}`, titleTranslation: null, kind: 'plan', wordCount: 20, state: 'ready', stages: Array(20).fill(0), started: false, ...over });
const plan = (): Plan => ({ goalWords: 1000, learnedWords: 10, sentence: 'Grow your English.', deckCount: 2, wordsPerDay: 10, decks: [planDeck('a'), planDeck('b', { position: 1 })] });
type Card = Deck['cards'][number];
const card = (i: number, over: Partial<Card> = {}): Card => ({ id: `c${i}`, position: i, word: `word${i}`, translation: `meaning${i}`, example: 'e', exampleTranslation: 'e', stage: 1, imageUrl: undefined, voiceUrl: undefined, cardReady: true, ...over });
const deck = (over: Partial<Deck> = {}): Deck => ({ id: 'd1', topic: 't', title: 'Your job interview', titleTranslation: null, reason: 'r', cefr: 'B1', kind: 'topic', wordCount: 3, status: 'ready', state: 'ready', cards: [card(0), card(1), card(2)], ...over });
const paddingOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.contentContainerStyle).paddingBottom as number;
const button = () => screen.queryByTestId('practice-button');

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  forgetPlan();
  events.length = 0;
  setClient({ capture: (event, props) => void events.push([event, props]), identify: () => {}, reset: () => {} });
  mockApi.fetchKaiNotice.mockResolvedValue(null);
});
afterEach(() => setClient(null));

test('the button says Practice, opens the Practice tab and sends one event', async () => {
  await render(<PracticeButton from="plan" bottom={0} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Practice' }));
  expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/review');
  expect(events).toEqual([['practice_button_tapped', { from: 'plan' }]]);
});

describe('My plan', () => {
  const shown = async (p: Plan | null = plan()) => {
    mockApi.fetchPlan.mockResolvedValue(p);
    await render(<DecksScreen />);
    await waitFor(() => expect(mockApi.fetchPlan).toHaveBeenCalled());
    await act(async () => {});
  };

  // Hamid, 2026-12-14: the button sits on a solid panel that goes down to the bottom of the screen (a deck row showed
  // around the floating button); the room under the button is the panel's padding now.
  test('a plan: the button sits above the tab bar, and the last row can scroll above it', async () => {
    await shown();
    expect(button()).toBeOnTheScreen();
    expect(StyleSheet.flatten(screen.getByTestId('practice-button-wrap').props.style)).toMatchObject({ bottom: 0, paddingBottom: layout.tabBarClearance + space[12] });
    expect(paddingOf('plan-rows')).toBeGreaterThanOrEqual(layout.tabBarClearance + space[12] + layout.buttonHeight);
  });

  test('a tap opens the Practice tab with from = plan', async () => {
    await shown();
    await fireEvent.press(button()!);
    expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/review');
    // 2026-12-14: My plan also says it was opened (`plan_tab_opened`, analytics-my-plan.test.tsx).
    expect(events.filter(([e]) => e !== 'plan_tab_opened')).toEqual([['practice_button_tapped', { from: 'plan' }]]);
  });

  test('hidden in Edit mode, back after Done', async () => {
    await shown();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
    expect(button()).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(button()).toBeOnTheScreen();
  });

  test('no button while the plan loads', async () => {
    let answer!: (p: Plan) => void;
    mockApi.fetchPlan.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await render(<DecksScreen />);
    expect(button()).toBeNull();
    await act(async () => answer(plan()));
    expect(button()).toBeOnTheScreen();
  });

  test('no button on a load error', async () => {
    mockApi.fetchPlan.mockRejectedValue(new Error('offline'));
    await render(<DecksScreen />);
    await act(async () => {});
    expect(screen.getByText('Try again')).toBeOnTheScreen();
    expect(button()).toBeNull();
  });

  test('no button before the learner has a plan', async () => {
    mockApi.fetchPlanStatus.mockResolvedValue({ state: 'none', steps: [] } as never);
    await shown(null);
    expect(button()).toBeNull();
  });
});

describe('a deck page', () => {
  const loaded = async (d = deck()) => {
    mockApi.fetchDeck.mockResolvedValue(d);
    await render(<DeckScreen />);
    await waitFor(() => expect(screen.getByRole('header', { name: d.title })).toBeOnTheScreen());
  };

  test('the button floats above the safe area, and the last word can scroll above it', async () => {
    await loaded();
    expect(button()).toBeOnTheScreen();
    expect(StyleSheet.flatten(screen.getByTestId('practice-button-wrap').props.style)).toMatchObject({ bottom: 0, paddingBottom: BOTTOM_INSET + space[12] }); // 2026-12-14: a solid panel
    expect(paddingOf('deck-words')).toBeGreaterThanOrEqual(BOTTOM_INSET + space[12] + layout.buttonHeight);
  });

  test('also on a deck that is not prepared yet', async () => {
    await loaded(deck({ state: 'skeleton', status: 'proposed', cards: [card(0, { cardReady: false, stage: 0 })] }));
    expect(button()).toBeOnTheScreen();
  });

  test('a tap opens the Practice tab (not this deck only) with from = deck', async () => {
    await loaded();
    await fireEvent.press(button()!);
    expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/review');
    expect(events).toEqual([['practice_button_tapped', { from: 'deck' }]]);
  });

  test('hidden while a word card is open', async () => {
    await loaded();
    await fireEvent.press(screen.getByLabelText(/^word1,/));
    expect(screen.getByTestId('card-popup')).toBeOnTheScreen();
    expect(button()).toBeNull();
  });
});
