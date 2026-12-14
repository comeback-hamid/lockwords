import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { Plan, PlanDeck } from '@/api/client';
import DecksScreen from '@/app/(tabs)/decks';
import { api } from '@/auth/boot';
import { SECURE_KEYS } from '@/auth/session-storage';
import { EDIT_HINT_KEY, resetEditHintForTests } from '@/decks/edit-hint';
import { clearKaiNotice, getKaiNotice } from '@/review/kai-notice';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  // The tab is in view while the screen is mounted.
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => effect(), [effect]);
  },
}));
jest.mock('@/auth/boot', () => ({ api: { fetchKaiNotice: jest.fn(), fetchPlan: jest.fn(), savePlanOrder: jest.fn(), removePlanDeck: jest.fn(), startPlan: jest.fn(), fetchPlanStatus: jest.fn() } }));
const mockStore = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => void mockStore.set(key, value)),
  deleteItemAsync: jest.fn(async (key: string) => void mockStore.delete(key)),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const deck = (id: string, title: string, over: Partial<PlanDeck> = {}): PlanDeck => ({ id, position: 0, title, titleTranslation: null, kind: 'plan', wordCount: 20, state: 'skeleton', stages: Array(20).fill(0), started: false, ...over });
const plan = (decks?: PlanDeck[]): Plan => {
  const list = decks ?? [
    deck('r', 'Random words · December', { kind: 'random', wordCount: 12, stages: Array(12).fill(1), state: 'ready' }),
    deck('a', 'Your job interview', { started: true, state: 'ready', stages: [...Array(12).fill(2), ...Array(8).fill(0)] }),
    deck('b', 'Food and eating out', { state: 'ready' }),
    deck('c', 'Everyday routines', { state: 'ready' }),
    deck('d', 'Travel problems'),
  ];
  return { goalWords: 1000, learnedWords: 360, sentence: 'Ready for your interview on 20 January.', deckCount: list.length, wordsPerDay: 10, decks: list.map((d, position) => ({ ...d, position })) };
};
const shown = async (p: Plan | null = plan()) => {
  mockApi.fetchPlan.mockResolvedValue(p);
  await render(<DecksScreen />);
  await waitFor(() => expect(mockApi.fetchPlan).toHaveBeenCalled());
  await act(async () => {});
};
const titles = () => screen.getAllByText(/^(Random words · December|Your job interview|Food and eating out|Everyday routines|Travel problems)$/).map((n) => n.props.children as string);
const editRow = (title: string) => screen.getByLabelText(new RegExp(`^${title},`));
const act1 = (title: string, actionName: string) => fireEvent(editRow(title), 'accessibilityAction', { nativeEvent: { actionName } });
const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
const tapAlert = async (label: string) => {
  const buttons = alertSpy.mock.calls.at(-1)![2]!;
  await act(async () => buttons.find((b) => b.text === label)!.onPress?.());
};

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  resetEditHintForTests();
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  clearKaiNotice();
});

describe('Decks tab (Figma D1)', () => {
  // V3 batch 4 (Hamid's yes, 2026-12-08): "YOUR PLAN", the goal line, "360 of 1,000 words"; "5 decks" with Edit.
  test('loading, then the band, the decks row with Edit and one row per deck', async () => {
    let answer!: (p: Plan) => void;
    mockApi.fetchPlan.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await render(<DecksScreen />);
    expect(screen.getByLabelText('Loading your plan…')).toBeOnTheScreen();
    await act(async () => answer(plan()));
    expect(screen.getByText('YOUR PLAN')).toBeOnTheScreen();
    expect(screen.getByText('Your next 1,000 words')).toBeOnTheScreen(); // 2026-12-14: the plan's size, in place of the goal sentence
    expect(screen.queryByText('Ready for your interview on 20 January.')).toBeNull();
    expect(screen.getByText('360 of 1,000 words')).toBeOnTheScreen();
    expect(screen.getByText('5 decks')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeOnTheScreen();
    expect(titles()).toEqual(['Random words · December', 'Your job interview', 'Food and eating out', 'Everyday routines', 'Travel problems']);
  });

  test('error: a message, and Try again loads once more', async () => {
    mockApi.fetchPlan.mockRejectedValueOnce(new Error('down')).mockResolvedValue(plan());
    await render(<DecksScreen />);
    await waitFor(() => expect(screen.getByText('Could not load your plan.')).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('5 decks')).toBeOnTheScreen());
  });

  test('a tap on a row opens that deck, with its place in the plan', async () => {
    await shown();
    await fireEvent.press(screen.getByRole('button', { name: 'Open deck, Travel problems' }));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/deck/[id]', params: { id: 'd', place: '5', of: '5' } });
  });

  // Round 5 (Tests replaced): Kai is a tab, so the Decks tab has no Kai button.
  test('no Kai button: Kai is a tab now', async () => {
    await shown();
    expect(screen.queryByRole('button', { name: /Kai/ })).toBeNull();
  });

  // Round 2 (docs/v2/round-2.md, part 5): gray until the first review, then green.
  // V3 batch 1 (Hamid's yes, 2026-12-08): the level squares became plant stages (a seed = never reviewed).
  // V3 batch 4 (Hamid's yes, 2026-12-08): the plants left the deck rows for the garden on the band; a row shows a
  // progress bar (the share of its words met) only when the deck was started.
  test('a word never reviewed is a seed; a reviewed word is a plant of its stage; a bar only on a started deck', async () => {
    await shown(plan([deck('a', 'Your job interview', { started: true, state: 'ready', wordCount: 5, stages: [0, 2, 0, 1, 0] }), deck('b', 'Food and eating out', { wordCount: 3, stages: [0, 0, 0] })]));
    // seeds: 3 of the first deck + 3 of the second; one sprout, one young plant.
    expect(screen.getAllByTestId('garden-count', { includeHiddenElements: true }).map((n) => n.props.children)).toEqual(['6', '1', '1', '0', '0', '0']);
    const bars = screen.getAllByTestId('deck-progress-fill');
    expect(bars).toHaveLength(1); // the deck that is not started has none
    expect([bars[0]!.props.style].flat(3).reduce((all: object, s: object) => ({ ...all, ...s }), {})).toMatchObject({ width: '40%' }); // 2 of 5 met
    expect(screen.queryByTestId('level-square', { includeHiddenElements: true })).toBeNull();
  });

  // Part 7: Kai's notice is read when the tab opens.
  // Round 5 (Tests replaced): the notice puts its dot on the Kai tab (kai-tab.test.tsx); Decks only reads it.
  test('Kai has a notice: it is read when the tab opens, so the Kai tab can show its dot', async () => {
    mockApi.fetchKaiNotice.mockResolvedValue({ id: 'n1', kind: 'hard', step: 1, lines: [{ text: 'I feel these words are **hard** for you. Is that right?' }], options: [] });
    await shown();
    expect(mockApi.fetchKaiNotice).toHaveBeenCalled();
    await waitFor(() => expect(getKaiNotice()).not.toBeNull());
  });

  test('no notice: no dot', async () => {
    await shown();
    expect(mockApi.fetchKaiNotice).toHaveBeenCalled();
    expect(screen.queryByTestId('kai-dot')).toBeNull();
  });

  test('a plan with no decks yet has no Edit', async () => {
    await shown(plan([]));
    expect(screen.getByText('0 decks')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });
});

describe('No plan yet (a learner from before V2)', () => {
  test('one button makes the plan; the page waits until the server says it is ready', async () => {
    jest.useFakeTimers();
    await shown(null);
    expect(screen.getByRole('button', { name: 'Make my plan' })).toBeEnabled();
    mockApi.startPlan.mockResolvedValue({ state: 'making', steps: [] });
    mockApi.fetchPlanStatus.mockResolvedValueOnce({ state: 'making', steps: [] }).mockResolvedValue({ state: 'ready', steps: [] });
    mockApi.fetchPlan.mockResolvedValue(plan());
    await fireEvent.press(screen.getByRole('button', { name: 'Make my plan' }));
    expect(screen.getByText('Making your plan…')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Make my plan' })).toBeDisabled();
    await act(async () => jest.advanceTimersByTimeAsync(1000));
    expect(screen.getByText('Making your plan…')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTimeAsync(1000));
    expect(screen.getByText('5 decks')).toBeOnTheScreen();
    jest.useRealTimers();
  });

  test('the plan could not be made: the page says so and the button works again', async () => {
    await shown(null);
    mockApi.startPlan.mockResolvedValue({ state: 'failed', steps: [] });
    await fireEvent.press(screen.getByRole('button', { name: 'Make my plan' }));
    await waitFor(() => expect(screen.getByText('Could not make your plan. Try again.')).toBeOnTheScreen());
    expect(screen.getByRole('button', { name: 'Make my plan' })).toBeEnabled();
  });
});

describe('Edit mode (Figma D2)', () => {
  const editing = async (p = plan()) => {
    await shown(p);
    await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
    await act(async () => {});
  };

  // Round 5 (Tests replaced): the Kai button is gone, so only the strip and the rows are checked.
  test('the strip tells how, and Done closes it', async () => {
    await editing();
    expect(screen.getByText('DRAG TO REORDER · SWIPE LEFT TO REMOVE')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Open deck, Travel problems' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('button', { name: 'Edit' })).toBeOnTheScreen();
  });

  test('a drag handle on every deck that may move; none on a started deck or a single-word deck', async () => {
    await editing();
    expect(screen.getAllByTestId('drag-handle', { includeHiddenElements: true })).toHaveLength(3);
    const names = (title: string) => (editRow(title).props.accessibilityActions as { name: string }[]).map((a) => a.name);
    expect(names('Random words · December')).toEqual(['delete']);
    expect(names('Your job interview')).toEqual(['delete']);
    expect(names('Food and eating out')).toEqual(['delete', 'moveDown']); // the first that may move: nothing above it to pass
    expect(names('Everyday routines')).toEqual(['delete', 'moveUp', 'moveDown']);
    expect(names('Travel problems')).toEqual(['delete', 'moveUp']);
  });

  test('a move shows at once and the server gets every plan deck in the new order, no single-word deck', async () => {
    await editing();
    mockApi.savePlanOrder.mockImplementation(async (ids) => plan(['r', ...ids].map((id) => plan().decks.find((d) => d.id === id)!)));
    await act1('Travel problems', 'moveUp');
    expect(titles()).toEqual(['Random words · December', 'Your job interview', 'Food and eating out', 'Travel problems', 'Everyday routines']);
    expect(mockApi.savePlanOrder).toHaveBeenCalledWith(['a', 'b', 'd', 'c']);
  });

  test('the server refuses the move: the old order is back and the page says so', async () => {
    await editing();
    mockApi.savePlanOrder.mockRejectedValue(new Error('deck_started'));
    await act1('Travel problems', 'moveUp');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not move the deck.'));
    expect(titles()).toEqual(['Random words · December', 'Your job interview', 'Food and eating out', 'Everyday routines', 'Travel problems']);
  });

  test('Delete asks first; Cancel removes nothing', async () => {
    await editing();
    await act1('Everyday routines', 'delete');
    expect(alertSpy).toHaveBeenCalledWith('Remove this deck?', 'Its 20 words leave Practice. This cannot be undone.', expect.any(Array));
    await tapAlert('Cancel');
    expect(mockApi.removePlanDeck).not.toHaveBeenCalled();
    expect(screen.getByText('Everyday routines')).toBeOnTheScreen();
  });

  test('Remove: the row is gone at once, the server is told, and its plan is shown', async () => {
    await editing();
    mockApi.removePlanDeck.mockResolvedValue(plan(plan().decks.filter((d) => d.id !== 'c')));
    await act1('Everyday routines', 'delete');
    await tapAlert('Remove');
    expect(mockApi.removePlanDeck).toHaveBeenCalledWith('c');
    expect(screen.queryByText('Everyday routines')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('4 decks')).toBeOnTheScreen();
  });

  test('any deck can be removed, also a started one; the red button is hidden until the row is pulled open', async () => {
    await editing();
    expect(screen.queryByRole('button', { name: 'Delete Your job interview' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete Your job interview', includeHiddenElements: true }));
    expect(alertSpy).toHaveBeenCalled();
  });

  test('Remove fails: the deck is back in its place and the page says so', async () => {
    await editing();
    mockApi.removePlanDeck.mockRejectedValue(new Error('down'));
    await act1('Everyday routines', 'delete');
    await tapAlert('Remove');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not remove the deck.'));
    expect(titles()).toEqual(['Random words · December', 'Your job interview', 'Food and eating out', 'Everyday routines', 'Travel problems']);
  });

  test('the slide hint plays once per install: the flag is kept on the phone and cleared by a fresh install', async () => {
    expect(SECURE_KEYS).toContain(EDIT_HINT_KEY);
    await editing();
    expect(mockStore.get(EDIT_HINT_KEY)).toBe('1');
    const { setItemAsync } = jest.requireMock<{ setItemAsync: jest.Mock }>('@/platform/key-store');
    expect(setItemAsync).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
    await act(async () => {});
    expect(setItemAsync).toHaveBeenCalledTimes(1);
  });
});
