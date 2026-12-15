import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { PracticeActivity } from '@/practice/activity';
import { MAX_WAIT_MS, practiceRun, practiceState, practiceTouch, practiceWait, resetPractice, sessionSeconds, setPracticeMinutes, setSessionSecondsForTests } from '@/practice/session';
import { dropAhead } from '@/practice/stream';
import { clearKaiNotice } from '@/review/kai-notice';
import { resetKeeper, setKeeperClock, setShelf, type Shelf } from '@/review/round-keeper';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import { resetSaves } from '@/review/saver';
import { clearSoundStates, setSoundState } from '@/review/sound-state';
import type { CheckItem, Round, RoundItem } from '@/review/types';

// Hamid, 2026-12-15: "When any loading happens, the learner waits, but it must not take from their time. This is very
// important." And: "Say the time is at 1:55 and you brought the next question. Don't cut it in the middle. Let them
// answer it, or go to the next card, and end then. You can hold at 2 minutes, but don't jump out."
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
jest.mock('@/review/speak', () => ({ sayWord: jest.fn(), loadVoice: jest.fn() }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const S = 1000;
const mockApi = jest.mocked(api);
const never = <T,>() => new Promise<T>(() => {});
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false });
const asCard = (i: number): RoundItem => ({ kind: 'card', card: card(i) });
const roundOf = (items: RoundItem[]): Round => ({ items, canLearnMore: false, canContinue: true, cards: items.flatMap((i) => (i.kind === 'card' ? [i.card] : [])) });
const saved = { id: 'c1', stage: 2, known: false, hard: false, backInDays: 3, again: false };
// Seconds go by one after another; the learner touches the screen all the time, so only a wait can stop the clock.
const spend = async (s: number) => {
  for (let i = 0; i < s; i++) {
    practiceTouch();
    await act(async () => void (await jest.advanceTimersByTimeAsync(S)));
  }
};
const open = async () => {
  await render(
    <PracticeActivity on>
      <ReviewScreen />
    </PracticeActivity>,
  );
  await act(async () => void (await jest.advanceTimersByTimeAsync(0)));
};
const openOn = async (items: RoundItem[]) => {
  setRound(items, 'today');
  setOpenInTab(true);
  await open();
};

let shelf: Shelf & { text: string | null };
jest.setTimeout(30_000);
beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 15, 10, 24) });
  jest.clearAllMocks();
  shelf = { text: null, read: async () => shelf.text, write: async (t) => void (shelf.text = t), remove: async () => void (shelf.text = null) };
  resetKeeper();
  setShelf(shelf);
  setKeeperClock(() => new Date(2026, 11, 15, 10, 24));
  resetPractice();
  setPracticeMinutes(2);
  resetSaves();
  clearKaiNotice();
  clearSoundStates();
  dropAhead();
  setRound([]);
  setOpenInTab(false);
  for (const call of Object.values(mockApi)) (call as jest.Mock).mockImplementation(never);
});
afterEach(() => {
  practiceRun(false);
  jest.useRealTimers();
});

describe('a wait holds the clock', () => {
  const run = (s: number) => {
    for (let i = 0; i < s; i++) {
      practiceTouch();
      jest.advanceTimersByTime(S);
    }
  };
  test('the time of a wait never counts, and the clock goes on right after it', () => {
    practiceRun(true);
    run(5);
    const done = practiceWait();
    run(15);
    expect(sessionSeconds()).toBe(5);
    done();
    run(3);
    expect(sessionSeconds()).toBe(8);
  });

  test('two waits at once: the clock goes on when the last one ends; ending one twice changes nothing', () => {
    practiceRun(true);
    const one = practiceWait();
    const two = practiceWait();
    run(5);
    one();
    one();
    run(5);
    expect(sessionSeconds()).toBe(0);
    two();
    run(4);
    expect(sessionSeconds()).toBe(4);
  });

  test('the app goes to the back during a wait: nothing of it counts', () => {
    practiceRun(true);
    run(2);
    const done = practiceWait();
    run(6);
    practiceRun(false);
    expect(sessionSeconds()).toBe(2);
    practiceRun(true);
    run(6);
    expect(sessionSeconds()).toBe(2);
    done();
    run(2);
    expect(sessionSeconds()).toBe(4);
  });

  test('a wait that never ends cannot freeze the clock for good', () => {
    practiceRun(true);
    practiceWait();
    run(MAX_WAIT_MS / S);
    expect(sessionSeconds()).toBeLessThanOrEqual(1);
    run(10);
    expect(sessionSeconds()).toBeGreaterThanOrEqual(9);
  });
});

describe('Practice: what holds the clock', () => {
  test('the cards are loading, and could not be loaded', async () => {
    await open();
    await spend(5);
    expect(sessionSeconds()).toBe(0);
    await spend(15); // the wait ended with the message
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    expect(sessionSeconds()).toBe(0);
    mockApi.fetchRoundItems.mockResolvedValue(roundOf([asCard(1), asCard(2)]));
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await spend(4);
    expect(sessionSeconds()).toBeGreaterThanOrEqual(3);
  });

  test('past the last card, while the next cards are on their way', async () => {
    mockApi.swipeCard.mockResolvedValue(saved);
    await openOn([asCard(1)]);
    await spend(5);
    const before = sessionSeconds();
    expect(before).toBeGreaterThanOrEqual(4);
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await spend(6);
    expect(screen.getByTestId('round-waiting')).toBeOnTheScreen();
    expect(sessionSeconds()).toBe(before);
  });

  test('the sound of the word on screen is loading; another word’s sound holds nothing', async () => {
    await openOn([asCard(1), asCard(2)]);
    await act(async () => setSoundState('w2', 'loading'));
    await spend(3);
    expect(sessionSeconds()).toBeGreaterThanOrEqual(2);
    const before = sessionSeconds();
    await act(async () => setSoundState('w1', 'loading'));
    await spend(8);
    expect(sessionSeconds()).toBe(before);
    await act(async () => setSoundState('w1', 'ready'));
    await spend(3);
    expect(sessionSeconds()).toBeGreaterThanOrEqual(before + 2);
  });

  test('Undo asks the server', async () => {
    mockApi.swipeCard.mockResolvedValue(saved);
    await openOn([asCard(1), asCard(2), asCard(3)]);
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await spend(1);
    const before = sessionSeconds();
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    await spend(6);
    expect(sessionSeconds()).toBe(before);
  });
});

describe('time is up', () => {
  test('1:55 and the next card comes: the clock holds at 2:00, the card stays as long as the learner needs, then the end', async () => {
    mockApi.swipeCard.mockResolvedValue(saved);
    await openOn([asCard(1), asCard(2), asCard(3)]);
    await act(() => setSessionSecondsForTests(115));
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await spend(30);
    expect(screen.getByText('2:00')).toBeOnTheScreen();
    expect(getRound().items[getRound().index]?.card.word).toBe('w2');
    expect(screen.queryByTestId('end-card')).toBeNull();
    expect(practiceState().stage).toBe('play');
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await spend(10);
    expect(screen.getByTestId('end-card')).toBeOnTheScreen();
  });

  test('the last card is swiped and the end cards take a while: no new card comes up to be taken away', async () => {
    await openOn([asCard(1), asCard(2), asCard(3)]); // the save and the streak both hang
    await act(() => setSessionSecondsForTests(120));
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    for (let s = 0; s < 12 && !screen.queryByTestId('end-card'); s++) {
      expect(screen.queryByRole('button', { name: 'Got it' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
      expect(screen.getByTestId('round-waiting')).toBeOnTheScreen();
      await spend(1);
      if (!screen.queryByTestId('end-card')) expect(screen.getByTestId('waiting-plant')).toBeOnTheScreen(); // never an empty white card
    }
    expect(screen.getByTestId('end-card')).toBeOnTheScreen();
    expect(getRound().items[getRound().index]?.card.word).toBe('w2');
  });

  test('a practice question open when time is up: it stays until it is answered, shows its result, then the end', async () => {
    mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 2 } as never);
    const check: CheckItem = { kind: 'check', card: card(1), check: { id: 'k1', cardId: 'c1', type: 'meaning', prompt: 'w1', options: ['right', 'wrong'], answer: 0 } as never };
    await openOn([check, asCard(2)]);
    await act(() => setSessionSecondsForTests(118));
    await spend(20);
    expect(screen.queryByTestId('end-card')).toBeNull();
    await fireEvent.press(screen.getByText('right'));
    await act(async () => void (await jest.advanceTimersByTimeAsync(500)));
    expect(screen.queryByTestId('end-card')).toBeNull(); // the result can be read first
    await spend(10);
    expect(screen.getByTestId('end-card')).toBeOnTheScreen();
  });

  test('the server’s late answer about a kept stack never changes the card on screen', async () => {
    shelf.text = JSON.stringify({ day: '2026-12-15', source: 'today', items: [asCard(1), asCard(2), asCard(3)], index: 1 });
    let late!: (r: Round) => void;
    mockApi.fetchRoundItems.mockReturnValue(new Promise((r) => (late = r)));
    await open();
    expect(getRound().items[getRound().index]?.card.word).toBe('w2');
    await act(() => setSessionSecondsForTests(120));
    await act(async () => late(roundOf([asCard(3), asCard(4)]))); // the server no longer has w2
    await spend(2);
    expect(getRound().items[getRound().index]?.card.word).toBe('w2');
    expect(getRound().items.slice(getRound().index + 1).map((i) => i.card.word)).toEqual(['w3', 'w4']);
    expect(screen.queryByTestId('end-card')).toBeNull();
  });
});
