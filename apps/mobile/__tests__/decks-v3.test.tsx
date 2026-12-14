import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { Plan, PlanDeck } from '@/api/client';
import DecksScreen from '@/app/(tabs)/decks';
import { api } from '@/auth/boot';
import { PlanView } from '@/decks';
import { gardenCounts } from '@/components/garden';
import { tap } from '@/feel';
import { takeKaiStart } from '@/kai-tab/start';

// V3 batch 4 (Figma D1, D1b, D1c, D2; docs/product.md 7.0 "Decks tab"): the plan header with the goal line in Caveat,
// the bar and the six plant stages with their legend; it shrinks to a small bar on scroll. "Add your own deck" is a
// full-width button; "N decks · Edit" sit on their own row. Deck rows are cards: a progress bar only on a started deck.
const mockRouter = { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => effect(), [effect]);
  },
}));
jest.mock('@/auth/boot', () => ({ api: { fetchKaiNotice: jest.fn(), fetchPlan: jest.fn(), savePlanOrder: jest.fn(), removePlanDeck: jest.fn(), startPlan: jest.fn(), fetchPlanStatus: jest.fn() } }));
jest.mock('@/platform/key-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => {}), deleteItemAsync: jest.fn(async () => {}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/feel', () => ({ ...jest.requireActual('@/feel'), tap: jest.fn() }));

const mockApi = jest.mocked(api);
const deck = (id: string, title: string, over: Partial<PlanDeck> = {}): PlanDeck => ({ id, position: 0, title, titleTranslation: null, kind: 'plan', wordCount: 20, state: 'ready', stages: Array(20).fill(0), started: false, ...over });
const plan = (over: Partial<Plan> = {}): Plan => {
  const decks = [
    deck('r', 'Random words · December', { kind: 'random', wordCount: 12, stages: [5, 4, 3, 2, 1, 1, 0, 0, 0, 0, 0, 0] }),
    deck('a', 'Your job interview', { started: true, stages: [...Array(12).fill(2), ...Array(8).fill(0)] }),
    deck('b', 'Travel problems', { state: 'skeleton' }),
  ];
  return { goalWords: 1000, learnedWords: 360, sentence: 'Ready for your interview on January 20', deckCount: decks.length, wordsPerDay: 10, decks: decks.map((d, position) => ({ ...d, position })), ...over };
};
const flat = (style: unknown) => [style].flat(5).reduce<Record<string, unknown>>((all, s) => ({ ...all, ...(s as object) }), {});

beforeEach(() => {
  jest.clearAllMocks();
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  takeKaiStart();
});

describe('the plan header (Figma D1)', () => {
  // Hamid, 2026-12-14 (Figma D1d): "Your next 1,000 words" took the goal line's place, in the same hand font.
  test('"YOUR PLAN", the title in the hand font, the bar and "360 of 1,000 words"', async () => {
    await render(<PlanView plan={plan()} />);
    expect(screen.getByText('YOUR PLAN')).toBeOnTheScreen();
    expect(screen.queryByText('Ready for your interview on January 20')).toBeNull();
    const goal = screen.getByText('Your next 1,000 words');
    expect(flat(goal.props.style).fontFamily).toBe('Caveat_700Bold');
    expect(screen.getByText('360 of 1,000 words')).toBeOnTheScreen();
    expect(screen.getByTestId('plan-bar').props.accessibilityValue).toEqual({ min: 0, max: 1000, now: 360 });
  });

  test('the six plant stages count the words of the plan at each stage, with the legend under them', async () => {
    await render(<PlanView plan={plan()} />);
    expect(screen.getAllByTestId('garden-stage', { includeHiddenElements: true })).toHaveLength(6);
    // seed 6 + 8 + 20; sprout 2; young plant 1 + 12; bud, flower, full bloom 1 each
    expect(screen.getAllByTestId('garden-count', { includeHiddenElements: true }).map((n) => n.props.children)).toEqual(['34', '2', '13', '1', '1', '1']);
    for (const name of ['Planted', 'Growing', 'Mastered']) expect(screen.getByText(name, { includeHiddenElements: true })).toBeOnTheScreen();
    // Build 12 feedback, item 83: no line over the four middle stages and no "Learning" label.
    expect(screen.queryByText('Learning', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByLabelText('Words at each stage: planted 34, growing 17, mastered 1')).toBeOnTheScreen();
  });

  // SRS and growth (Hamid, 2026-12-09): -1 is a word not planted yet. It is in no stage (it was counted as a seed).
  test('gardenCounts: a word not planted yet is in no stage; a stage above 5 is a full bloom', () => {
    expect(gardenCounts([[-1, 0, 7], [3]])).toEqual([1, 0, 0, 1, 0, 1]);
  });
});

describe('the decks bar and the rows (Figma D1)', () => {
  test('"Add your own deck" is a full-width button; "3 decks" and Edit sit on the row under it', async () => {
    const onNewDeck = jest.fn();
    const onEdit = jest.fn();
    await render(<PlanView plan={plan()} onNewDeck={onNewDeck} onEdit={onEdit} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add your own deck' }));
    expect(onNewDeck).toHaveBeenCalled();
    expect(screen.getByText('3 decks')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
    expect(onEdit).toHaveBeenCalled();
    expect(screen.queryByText('New deck')).toBeNull(); // the old last row is gone
  });

  test('the onboarding pop-up gives no handlers: no Add button and no Edit, only the count', async () => {
    await render(<PlanView plan={plan()} />);
    expect(screen.queryByRole('button', { name: 'Add your own deck' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.getByText('3 decks')).toBeOnTheScreen();
  });

  test('a progress bar only on a started deck, filled with its share of words met; no plant strip in a row', async () => {
    await render(<PlanView plan={plan()} />);
    const bars = screen.getAllByTestId('deck-progress-fill');
    expect(bars).toHaveLength(2); // the random deck and "Your job interview"; "Travel problems" is all new
    expect(flat(bars[1]!.props.style).width).toBe('60%'); // 12 of 20
    expect(screen.queryByTestId('level-square')).toBeNull();
    expect(screen.getByText('20 words · all new')).toBeOnTheScreen();
  });
});

describe('the Decks tab', () => {
  const shown = async () => {
    mockApi.fetchPlan.mockResolvedValue(plan());
    await render(<DecksScreen />);
    await waitFor(() => expect(screen.getByText('YOUR PLAN')).toBeOnTheScreen());
    await act(async () => {});
  };

  test('"Add your own deck" opens the Kai tab with a new deck started, with a gentle tap', async () => {
    await shown();
    await fireEvent.press(screen.getByRole('button', { name: 'Add your own deck' }));
    expect(tap).toHaveBeenCalledWith('light');
    expect(takeKaiStart()).toBe('deck');
    expect(mockRouter.navigate).toHaveBeenCalledWith('/kai');
  });

  test('on scroll the header shrinks to the small bar (Figma D1c): "Your plan" and the bar, no Add button', async () => {
    await shown();
    const small = () => screen.queryByTestId('plan-small');
    expect(small()).toBeNull(); // hidden from screen readers and taps while the big header shows
    await fireEvent.scroll(screen.getByTestId('plan-rows'), { nativeEvent: { contentOffset: { x: 0, y: 400 }, contentSize: { width: 393, height: 2000 }, layoutMeasurement: { width: 393, height: 852 } } });
    expect(small()).toBeOnTheScreen();
    expect(screen.getByText('Your plan')).toBeOnTheScreen();
    await fireEvent.scroll(screen.getByTestId('plan-rows'), { nativeEvent: { contentOffset: { x: 0, y: 0 }, contentSize: { width: 393, height: 2000 }, layoutMeasurement: { width: 393, height: 852 } } });
    expect(small()).toBeNull();
  });

  test('Edit mode (Figma D2): the how-to line and Done, then the rows as cards', async () => {
    await shown();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByText('DRAG TO REORDER · SWIPE LEFT TO REMOVE')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('button', { name: 'Add your own deck' })).toBeOnTheScreen();
  });
});
