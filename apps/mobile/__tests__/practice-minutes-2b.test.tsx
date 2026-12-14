import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { takeKaiStart } from '@/kai-tab/start';
import { practiceState, resetPractice, setPracticeMinutes, setSessionSecondsForTests } from '@/practice/session';
import { clearKaiNotice, forgetKaiNoticeRead } from '@/review/kai-notice';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import type { Round } from '@/review/types';

// b20-practice-minutes, app part 2B (specs/review/mobile): the practice screen has a clock, no rounds and no round card.
// The cards flow from one server answer to the next until the learner's minutes are reached; the card on screen is
// finished first; then the end cards (celebration, planted, watered), Kai's message and the widget card as before, and
// the practice more page ("Practice for 3 more minutes", "I'm done for today").
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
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
    fetchProfile: jest.fn(),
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
jest.mock('@/kai/kai', () => {
  const { View } = jest.requireActual('react-native');
  return { Kai: ({ state = 'idle' }: { state?: string }) => <View testID={`kai-${state}`} />, kaiSizeFor: (n: number) => n };
});

const mockApi = jest.mocked(api);
let next = 0;
const card = (i: number, over: Partial<ReviewCard> = {}): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Your job interview', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, planted: true, canUseIt: true, ...over });
const round = (n: number, over: Partial<Round> = {}, cardOver: Partial<ReviewCard> = {}): Round => {
  const cards = Array.from({ length: n }, () => card(next++, cardOver));
  return { items: cards.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards, canContinue: true, ...over };
};
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 50))));
const gotIt = async () => fireEvent.press(await screen.findByRole('button', { name: 'Got it' }));
const topWord = () => (getRound().items[getRound().index]?.card.word ?? null);
// The minutes are reached while the card on screen is shown.
const reachGoal = () => act(() => setSessionSecondsForTests(240));
// Goes through the end cards with taps, as a swipe does.
async function tapEndCard() {
  await fireEvent.press(await screen.findByTestId('end-card'));
  await settle();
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
  mockApi.fetchRoundItems.mockResolvedValue(round(3));
  mockApi.nextRound.mockImplementation(async () => round(3));
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: false });
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.swipeCard.mockImplementation(async (id: string) => ({ id, stage: 1, planted: true, known: false, hard: false, backInDays: 1, again: false }) as never);
  mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 2 } as never);
  mockApi.fetchMemory.mockResolvedValue({ byStage: [], new: 0, learning: 10, mastered: 0, gapsInDays: [] } as never);
  mockApi.fetchSummary.mockResolvedValue({ day: '2026-12-12', name: null, streakDays: 5, goalMinutes: 4, practiceSeconds: 0, goalReached: false, today: { words: 0, minutes: 0, gotIt: 0, hard: 0, tooEasy: 0, easy: 0, known: 0, stages: [], planted: 3, watered: 5 } } as never);
  mockApi.fetchProfile.mockResolvedValue({ name: 'Maya' } as never);
  mockApi.savePracticeTime.mockResolvedValue({} as never);
});

describe('the clock', () => {
  test('halfway: 2:00 and the circle half full; read as "2 of 4 minutes"; no progress bar, no "words left"', async () => {
    await render(<ReviewScreen />);
    await screen.findByRole('button', { name: 'Got it' });
    await act(() => setSessionSecondsForTests(120));
    expect(screen.getByText('2:00')).toBeOnTheScreen();
    expect(screen.getByTestId('practice-circle').props.accessibilityValue).toMatchObject({ now: 120, max: 240 });
    expect(screen.getByLabelText('2 of 4 minutes')).toBeOnTheScreen();
    expect(screen.queryByTestId('round-progress')).toBeNull();
    expect(screen.queryByText(/left/)).toBeNull();
  });

  test('a screen reader hears whole minutes: 1:30 of 4:00 is "1 of 4 minutes"', async () => {
    await render(<ReviewScreen />);
    await screen.findByRole('button', { name: 'Got it' });
    await act(() => setSessionSecondsForTests(90));
    expect(screen.getByText('1:30')).toBeOnTheScreen();
    expect(screen.getByLabelText('1 of 4 minutes')).toBeOnTheScreen();
  });
});

describe('cards with no rounds', () => {
  test('the end of one answer: the next answer’s first card shows at once, with no round card', async () => {
    await render(<ReviewScreen />);
    await gotIt();
    await gotIt();
    expect(mockApi.nextRound).toHaveBeenCalledTimes(1); // asked ahead, with 3 items left
    await gotIt();
    await waitFor(() => expect(topWord()).toBe('w3'));
    expect(screen.queryByTestId('round-card')).toBeNull();
    expect(screen.queryByTestId('end-card')).toBeNull();
  });

  test('nothing more while new words are made: Kai’s line, and the clock stops', async () => {
    mockApi.nextRound.mockResolvedValue(round(0, { canContinue: false, wordsMaking: true }));
    await render(<ReviewScreen />);
    for (let i = 0; i < 3; i++) await gotIt();
    await screen.findByText('Kai is making your next words.');
    expect(screen.getByText('Come back in a little while.')).toBeOnTheScreen();
    expect(practiceState().stage).toBe('play'); // the time so far stays; no end cards
  });
});

describe('time is up mid-card', () => {
  test('the card stays; the celebration card comes after its swipe; the end cards have no Undo', async () => {
    await render(<ReviewScreen />);
    await screen.findByRole('button', { name: 'Got it' });
    await reachGoal();
    expect(topWord()).toBe('w0');
    expect(screen.queryByTestId('end-card')).toBeNull();
    await gotIt();
    await screen.findByTestId('end-card');
    expect(screen.getByRole('header', { name: 'You made it!' })).toBeOnTheScreen();
    expect(screen.getByText('At least 4 minutes, done. Promise kept.')).toBeOnTheScreen();
    expect(screen.getByText('6 days in a row')).toBeOnTheScreen(); // a 5-day streak: the day's first goal makes 6
    expect(screen.getByTestId('kai-celebrate')).toBeOnTheScreen();
    expect(screen.getByText('Swipe to continue')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(getRound().items.length - getRound().index).toBe(2); // the cards not shown wait for the next session
  });
});

describe('the planted and watered cards', () => {
  test('three new words: "You planted 3 new words" lists them; reviews: "You watered N words"', async () => {
    mockApi.fetchRoundItems.mockResolvedValue(round(3, {}, { stage: 0, planted: false }));
    mockApi.swipeCard.mockImplementation(async (id: string) => ({ id, stage: 0, planted: true, known: false, hard: false, backInDays: 1, again: false }) as never);
    await render(<ReviewScreen />);
    await gotIt();
    await gotIt();
    await reachGoal();
    await gotIt();
    await tapEndCard();
    expect(screen.getByRole('header', { name: 'You planted 3 new words' })).toBeOnTheScreen();
    for (const w of ['w3', 'w4', 'w5']) expect(screen.getByText(w)).toBeOnTheScreen();
    expect(screen.getByTestId('end-plant-c3-clip-plant', { includeHiddenElements: true })).toBeTruthy();
  });

  test('only reviews: no planted card; each watered word plays its one event (grow, back)', async () => {
    mockApi.fetchRoundItems.mockResolvedValue({ ...round(0), items: [{ kind: 'card', card: card(10, { word: 'bold', stage: 1 }) }, { kind: 'card', card: card(11, { word: 'cozy', stage: 2 }) }] });
    mockApi.swipeCard.mockImplementation(async (id: string) => (id === 'c10' ? { id, stage: 2, planted: true, known: false, hard: false, backInDays: 3, again: false } : { id, stage: 1, planted: true, known: false, hard: true, backInDays: 1, again: false }) as never);
    await render(<ReviewScreen />);
    await gotIt();
    await reachGoal();
    await fireEvent.press(await screen.findByRole('button', { name: 'Hard' }));
    await tapEndCard();
    expect(screen.queryByText(/You planted/)).toBeNull();
    expect(screen.getByRole('header', { name: 'You watered 2 words' })).toBeOnTheScreen();
    expect(screen.getByTestId('end-plant-c10-clip-grow-sprout-young', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('end-plant-c11-clip-back-young-sprout', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('after the end cards', () => {
  test('the practice more page: "Practice for 3 more minutes" (it starts on 3) starts a new session at 0:00', async () => {
    await render(<ReviewScreen />);
    await reachGoal();
    await gotIt();
    await tapEndCard(); // celebration
    await tapEndCard(); // watered (the words were planted before)
    await screen.findByRole('button', { name: 'Practice for 3 more minutes' });
    expect(screen.getByRole('button', { name: 'I’m done for today' })).toBeOnTheScreen();
    expect(screen.queryByText(/planted|watered/)).toBeNull(); // no counts on this page
    await fireEvent.press(screen.getByRole('button', { name: 'Practice for 3 more minutes' }));
    await screen.findByRole('button', { name: 'Got it' });
    expect(screen.getByText('0:00')).toBeOnTheScreen();
    expect(topWord()).toBe('w1'); // the cards that waited come first
  });

  test('the extra minutes reached: "You did 3 more minutes!" with Kai cheering', async () => {
    await render(<ReviewScreen />);
    await reachGoal();
    await gotIt();
    await tapEndCard();
    await tapEndCard();
    await fireEvent.press(await screen.findByRole('button', { name: 'Practice for 3 more minutes' }));
    await screen.findByRole('button', { name: 'Got it' });
    await reachGoal();
    await gotIt();
    await screen.findByTestId('end-card');
    expect(screen.getByRole('header', { name: 'You did 3 more minutes!' })).toBeOnTheScreen();
    expect(screen.getByTestId('kai-cheer')).toBeOnTheScreen();
  });

  test('"I’m done for today": "See you tomorrow!" with Kai awake and today’s numbers; "Practice more" starts a session', async () => {
    await render(<ReviewScreen />);
    await reachGoal();
    await gotIt();
    await tapEndCard();
    await tapEndCard();
    await fireEvent.press(await screen.findByRole('button', { name: 'I’m done for today' }));
    await screen.findByRole('header', { name: 'See you tomorrow!' });
    expect(screen.getByTestId('kai-greeting')).toBeOnTheScreen(); // awake and happy, not the sleeping pose
    expect(screen.queryByTestId('kai-goodnight')).toBeNull();
    expect(screen.getByText('3')).toBeOnTheScreen();
    expect(screen.getByText('5')).toBeOnTheScreen();
    expect(practiceState().stage).toBe('done');
    await fireEvent.press(screen.getByRole('button', { name: 'Practice more' }));
    await screen.findByRole('button', { name: 'Got it' });
    expect(practiceState()).toMatchObject({ stage: 'play', extra: true });
  });

  test('coming back to the tab after the goal without choosing: the practice more page', async () => {
    const first = await render(<ReviewScreen />);
    await reachGoal();
    await gotIt();
    await tapEndCard();
    await tapEndCard();
    await screen.findByRole('button', { name: 'Practice for 3 more minutes' });
    await first.unmount();
    setOpenInTab(false);
    await render(<ReviewScreen />);
    await screen.findByRole('button', { name: 'Practice for 3 more minutes' });
  });
});
