import { act, render, waitFor } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { sessionWords } from '@/practice/end-words';
import { resetPractice } from '@/practice/session';
import { resetKeeper, setKeeperClock, setShelf, startKeeping, type Kept, type Shelf } from '@/review/round-keeper';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import type { Done } from '@/review/rounds';
import type { Round, RoundItem } from '@/review/types';
import { tapped } from '@/widgets/tapped';

// The planted count of the end cards was sometimes too small (Hamid, TestFlight build 25, 2026-12-14: "1 word planted"
// after a session with many new words). The count comes from the session's log. These are the ways the log lost new
// words, or the count left them out:
// 1. the app started again in the middle of a session (iOS had closed it, or a new build was installed) and the kept
//    stack could not be opened as it was: the stack was loaded fresh and the kept log was thrown away;
// 2. the app was opened by a tap on a widget word (or on the daily reminder): the tapped word replaced the stack, and
//    the log with it;
// 3. a new word that was also answered in a quick check of the same server answer (the check's copy of the word still
//    said "not planted") was left out, and so was one whose last answer had no saved state yet.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('@/auth/boot', () => ({
  api: { fetchRoundItems: jest.fn(), fetchRound: jest.fn(), fetchReviewHome: jest.fn(), fetchSummary: jest.fn(), fetchProfile: jest.fn(), nextRound: jest.fn(), fetchKaiNotice: jest.fn(), swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), savePracticeTime: jest.fn() },
}));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (i: number, over: Partial<ReviewCard> = {}): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Numbers', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 0, planted: false, canUseIt: false, ...over });
const asCard = (i: number, over: Partial<ReviewCard> = {}): RoundItem => ({ kind: 'card', card: card(i, over) });
const roundOf = (items: RoundItem[]): Round => ({ items, canLearnMore: false, canContinue: true, cards: items.flatMap((i) => (i.kind === 'card' ? [i.card] : [])) });
// A new word swiped Got it and saved: planted as a seed.
const plantedEntry = (i: number): Done => ({ key: `c${i}`, cardId: `c${i}`, kind: 'new', word: `w${i}`, before: { stage: 0, planted: false }, after: { stage: 0, planted: true, known: false } });

let stored: string | null = null;
const shelf: Shelf = { read: async () => stored, write: async (t) => void (stored = t), remove: async () => void (stored = null) };
const NOON = new Date(2026, 11, 14, 12, 0);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 50))));

beforeEach(() => {
  jest.clearAllMocks();
  resetKeeper();
  setShelf(shelf);
  setKeeperClock(() => NOON);
  resetPractice();
  setRound([]);
  setOpenInTab(false);
  tapped.take();
  stored = null;
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 3, dueCount: 0, widgetCardOpen: false } as never);
  mockApi.fetchSummary.mockRejectedValue(new Error('none'));
  mockApi.fetchKaiNotice.mockResolvedValue(null as never);
});

describe('the words of the end cards, from the log', () => {
  test('a new word that was also answered in a quick check stays planted (the check’s copy of the word said "not planted")', () => {
    const log: Done[] = [
      plantedEntry(1),
      plantedEntry(2),
      // The first session's check about word 1: its card came with the same server answer, before the swipe.
      { key: 'check:k1', cardId: 'c1', kind: 'practice', right: true, word: 'w1', before: { stage: 0, planted: false }, after: { stage: 0, planted: false } },
    ];
    const { planted, watered } = sessionWords(log, 's');
    expect(planted.map((w) => w.word)).toEqual(['w1', 'w2']);
    expect(watered).toEqual([]);
  });
  test('a new word whose later answer has no saved state yet keeps the state of its swipe', () => {
    const log: Done[] = [plantedEntry(1), { key: 'check:k1', cardId: 'c1', kind: 'practice', right: false, word: 'w1', before: { stage: 0, planted: true } }];
    expect(sessionWords(log, 's').planted.map((w) => w.word)).toEqual(['w1']);
  });
  test('a new word swiped Too easy is still not planted; a new word whose save said "not planted" is not either', () => {
    const log: Done[] = [
      { ...plantedEntry(1), easy: true, after: { stage: 0, planted: false, known: true } },
      { ...plantedEntry(2), after: { stage: 0, planted: false } },
      plantedEntry(3),
    ];
    expect(sessionWords(log, 's').planted.map((w) => w.word)).toEqual(['w3']);
  });
  test('a reviewed word’s plant shows the newest stage the server said', () => {
    const log: Done[] = [
      { key: 'c1', cardId: 'c1', kind: 'review', word: 'w1', before: { stage: 1, planted: true }, after: { stage: 2, planted: true } },
      { key: 'check:k1', cardId: 'c1', kind: 'practice', right: true, word: 'w1', before: { stage: 2, planted: true } },
    ];
    expect(sessionWords(log, 's').watered.map((w) => [w.word, w.after.stage])).toEqual([['w1', 2]]);
  });
});

describe('the session’s log lives through a new start of the app', () => {
  const keptRound = (): Kept => ({ day: '2026-12-14', source: 'next', items: [asCard(1), asCard(2), asCard(3), asCard(4)], index: 3, log: [plantedEntry(1), plantedEntry(2), plantedEntry(3)], phase: 'round' });

  test('the kept stack cannot be opened as it was (the server has other cards now): the fresh stack keeps the session’s log', async () => {
    stored = JSON.stringify(keptRound());
    mockApi.nextRound.mockResolvedValue(roundOf([asCard(20), asCard(21)]) as never); // c4 is not in it
    mockApi.fetchRoundItems.mockResolvedValue(roundOf([asCard(20), asCard(21)]) as never);
    startKeeping();
    await render(<ReviewScreen />);
    await waitFor(() => expect(getRound().items.map((i) => i.card.id)).toEqual(['c20', 'c21']));
    expect(getRound().log.map((d) => d.cardId)).toEqual(['c1', 'c2', 'c3']);
    expect(sessionWords(getRound().log, 's').planted).toHaveLength(3);
  });

  // Tab loading fix (2026-12-14; Tests replaced: "the first read of the server fails, the second works"): the kept
  // stack shows at once and stays when the server cannot be read; the session's log stays with it.
  test('the read of the server fails: the kept stack stays, and so does the log', async () => {
    stored = JSON.stringify(keptRound());
    mockApi.nextRound.mockRejectedValue(new Error('offline'));
    mockApi.fetchRoundItems.mockResolvedValue(roundOf([asCard(4), asCard(20)]) as never);
    startKeeping();
    await render(<ReviewScreen />);
    await waitFor(() => expect(getRound().items.length).toBe(4));
    await act(async () => {});
    expect(getRound().index).toBe(3);
    expect(getRound().log.map((d) => d.cardId)).toEqual(['c1', 'c2', 'c3']);
  });

  test('the app is opened by a tap on a widget word: the tapped word comes first and the log stays', async () => {
    stored = JSON.stringify(keptRound());
    mockApi.fetchRound.mockResolvedValue([card(50, { stage: 1, planted: true })] as never);
    mockApi.fetchRoundItems.mockResolvedValue(roundOf([asCard(4)]) as never);
    mockApi.nextRound.mockResolvedValue(roundOf([asCard(4)]) as never);
    startKeeping();
    tapped.set('c50');
    await render(<ReviewScreen />);
    await waitFor(() => expect(getRound().items[0]?.card.id).toBe('c50'));
    await settle();
    expect(getRound().log.map((d) => d.cardId)).toEqual(['c1', 'c2', 'c3']);
  });

  test('a stack kept after the goal (the practice more page) gives its log to no new session', async () => {
    stored = JSON.stringify({ ...keptRound(), phase: 'more', end: null });
    mockApi.fetchRound.mockResolvedValue([card(50, { stage: 1, planted: true })] as never);
    startKeeping();
    tapped.set('c50');
    await render(<ReviewScreen />);
    await waitFor(() => expect(getRound().items[0]?.card.id).toBe('c50'));
    await settle();
    expect(getRound().log).toEqual([]);
  });
});
