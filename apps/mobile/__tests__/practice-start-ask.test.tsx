import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { PracticeButton } from '@/decks/practice-button';
import { takeKaiStart } from '@/kai-tab/start';
import { practiceState, resetPractice, sessionSeconds, setPracticeMinutes, setSessionSecondsForTests } from '@/practice/session';
import { askPracticeStart, clearPracticeStart, practiceStartAsked, practiceStartMove, START_ASK_MS } from '@/practice/start-ask';
import { isIntroDone } from '@/review/intro';
import { clearKaiNotice, forgetKaiNoticeRead } from '@/review/kai-notice';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import type { Round } from '@/review/types';

// Hamid, 2026-12-14 (TestFlight build 25): "My plan tab: the Practice button only opens the Practice tab. It must open
// the practice with cards to flip, at once." After the day's minutes the tab stood on the practice more page (or on
// "See you tomorrow"), so the button led to one more button. Now the button asks for a start (src/practice/start-ask.ts)
// and the tab starts a new session from those two pages, as its own button does.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => {
    jest.requireActual('react').useEffect(fn, [fn]);
  },
}));
jest.mock('@/auth/boot', () => ({
  api: { fetchRoundItems: jest.fn(), fetchReviewHome: jest.fn(), nextRound: jest.fn(), fetchKaiNotice: jest.fn(), closeWidgetCard: jest.fn(), swipeCard: jest.fn(), answerCheck: jest.fn(), undoSwipe: jest.fn(), fetchMemory: jest.fn(), fetchSummary: jest.fn(), savePracticeTime: jest.fn() },
}));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k), mockClear: () => kept.clear() };
});
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
let next = 0;
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Your job interview', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, planted: true, canUseIt: true });
const round = (n: number): Round => {
  const cards = Array.from({ length: n }, () => card(next++));
  return { items: cards.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards, canContinue: true };
};
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 50))));
const gotIt = async () => fireEvent.press(await screen.findByRole('button', { name: 'Got it' }));
// The minutes are reached while a card shows; its swipe brings the end cards; taps go through them to the more page.
async function toMorePage() {
  await screen.findByRole('button', { name: 'Got it' });
  await act(() => setSessionSecondsForTests(240));
  await gotIt();
  for (let i = 0; i < 3 && getRound().phase === 'end'; i++) {
    await fireEvent.press(await screen.findByTestId('end-card', {}, { timeout: 3000 }));
    await settle();
  }
  await waitFor(() => expect(getRound().phase).toBe('more'), { timeout: 3000 });
}
// A card the learner can flip, with the clock of a new session at 0:00.
async function expectNewSession() {
  await screen.findByRole('button', { name: 'Got it' }, { timeout: 3000 });
  expect(screen.getByTestId('practice-clock')).toBeOnTheScreen();
  expect(practiceState()).toMatchObject({ stage: 'play', extra: true });
  expect(sessionSeconds()).toBe(0);
  expect(practiceStartAsked()).toBeNull(); // used up: it never starts a second session later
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
  clearPracticeStart();
  (jest.requireMock('@/platform/key-store') as { mockClear(): void }).mockClear();
  jest.mocked(isIntroDone).mockResolvedValue(true);
  mockApi.fetchRoundItems.mockResolvedValue(round(6));
  mockApi.nextRound.mockImplementation(async () => round(6));
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: false });
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.swipeCard.mockImplementation(async (id: string) => ({ id, stage: 2, planted: true, known: false, hard: false, backInDays: 3, again: false }) as never);
  mockApi.fetchMemory.mockResolvedValue({ byStage: [], new: 0, learning: 10, mastered: 0, gapsInDays: [] } as never);
  mockApi.fetchSummary.mockResolvedValue({ day: '2026-12-12', name: null, streakDays: 4, goalMinutes: 4, practiceSeconds: 0, goalReached: false, today: { words: 0, minutes: 0, gotIt: 0, hard: 0, tooEasy: 0, easy: 0, known: 0, stages: [], planted: 0, watered: 2 } } as never);
  mockApi.savePracticeTime.mockResolvedValue({} as never);
});

describe('what the tab does with an asked start (practiceStartMove)', () => {
  const at = 1_000_000;
  test('nothing asked: nothing to do', () => {
    expect(practiceStartMove(null, 'more', at)).toBe('wait');
  });
  test('the practice more page and the done page: a new session starts', () => {
    expect(practiceStartMove(at, 'more', at)).toBe('start');
    expect(practiceStartMove(at, 'done', at)).toBe('start');
  });
  test('still loading, or on the way back from Kai or the widget page: wait for the page', () => {
    for (const where of ['loading', 'kai', 'kaiOpen', 'widgetOpen']) expect(practiceStartMove(at, where, at)).toBe('wait');
  });
  test('a card is there already, the end cards, the widget card, nothing more today, an error: the ask is dropped', () => {
    for (const where of ['round', 'end', 'widget', 'over', 'failed']) expect(practiceStartMove(at, where, at)).toBe('drop');
  });
  test('an old ask never starts a session later', () => {
    expect(practiceStartMove(at, 'more', at + START_ASK_MS + 1)).toBe('drop');
    expect(practiceStartMove(at, 'loading', at + START_ASK_MS + 1)).toBe('drop');
  });
});

test('the Practice button asks for a start and opens the Practice tab', async () => {
  await render(<PracticeButton from="plan" bottom={0} />);
  expect(practiceStartAsked()).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Practice' }));
  expect(practiceStartAsked()).not.toBeNull();
  expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/review');
});

test('the tab stands on the practice more page: the button lands on a card of a new session at 0:00', async () => {
  await render(<ReviewScreen />);
  await toMorePage();
  expect(screen.queryByRole('button', { name: 'Got it' })).toBeNull();
  await act(async () => askPracticeStart());
  await expectNewSession();
});

test('the tab stands on "See you tomorrow": the button lands on a card too', async () => {
  await render(<ReviewScreen />);
  await toMorePage();
  await fireEvent.press(screen.getByRole('button', { name: /done for today/ }));
  await waitFor(() => expect(getRound().phase).toBe('done'));
  await act(async () => askPracticeStart());
  await expectNewSession();
});

test('the tab was not open yet (a restart after the goal): it loads, shows no more page, and starts', async () => {
  const first = await render(<ReviewScreen />);
  await toMorePage();
  await first.unmount();
  setOpenInTab(false); // a restart: nothing is on screen yet
  askPracticeStart();
  await render(<ReviewScreen />);
  await expectNewSession();
  expect(screen.queryByRole('button', { name: /more minutes/ })).toBeNull();
});

test('a card is already on screen: the session goes on as it is, and the ask is used up', async () => {
  await render(<ReviewScreen />);
  await screen.findByRole('button', { name: 'Got it' });
  await act(() => setSessionSecondsForTests(30));
  await act(async () => askPracticeStart());
  await settle();
  expect(practiceStartAsked()).toBeNull();
  expect(practiceState()).toMatchObject({ stage: 'play', extra: false });
  expect(sessionSeconds()).toBe(30);
  expect(screen.getByRole('button', { name: 'Got it' })).toBeOnTheScreen();
});
