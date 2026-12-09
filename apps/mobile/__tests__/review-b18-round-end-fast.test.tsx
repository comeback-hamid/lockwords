import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import { api } from '@/auth/boot';
import RoundScreen from '@/app/review/round';
import * as SecureStore from '@/platform/key-store';
import { resetRoundEndAhead } from '@/review/round-end';
import { countRound } from '@/review/rounds';
import { getRound, setRound } from '@/review/round-store';
import { resetReviewRules } from '@/review/rules';
import { resetSaves } from '@/review/saver';

// Build 17 feedback, item 129 (Hamid): "After a swipe, an empty card shows for about a second before the next one."
// Between two cards the next one is already drawn. The empty card was the wait after the LAST swipe of a round: the
// last save, then the streak, the learned words and the name were read before the round card came. Now they are read
// ahead on the round's last item, and the round card comes with the swipe. What needs the save still waits for it.
const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({
  api: {
    swipeCard: jest.fn(),
    undoSwipe: jest.fn(),
    fetchMemory: jest.fn(),
    fetchSummary: jest.fn(),
    fetchProfile: jest.fn(),
    fetchReviewRules: jest.fn(async () => ({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] })),
  },
}));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const card = (i: number, over: Partial<ReviewCard> = {}): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Family', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false, ...over });
const never = () => new Promise<never>(() => {});
const flush = async () => {
  for (let i = 0; i < 6; i++) await act(async () => {});
};

beforeEach(async () => {
  jest.clearAllMocks();
  resetReviewRules();
  resetSaves();
  resetRoundEndAhead();
  mockStore.clear();
  jest.mocked(api.swipeCard).mockResolvedValue({ again: false, stage: 2 } as never);
  jest.mocked(api.fetchMemory).mockResolvedValue({ byStage: [], new: 0, learning: 4, mastered: 0, gapsInDays: [] } as never);
  jest.mocked(api.fetchSummary).mockResolvedValue({ day: '2026-12-10', streakDays: 1 } as never);
  jest.mocked(api.fetchProfile).mockResolvedValue({ name: 'Hamid' } as never);
});

test('the last swipe brings the round card at once, while that swipe is still being saved: no waiting card', async () => {
  const onDone = jest.fn();
  const onGoOn = jest.fn();
  setRound([card(1), card(2)]);
  await render(<RoundScreen inTab onDone={onDone} onGoOn={onGoOn} />);
  await act(async () => fireEvent.press(screen.getByLabelText('Got it')));
  await flush(); // the first swipe is saved, then the extras are read ahead
  expect(api.fetchSummary).toHaveBeenCalled();
  let saved!: (v: unknown) => void;
  jest.mocked(api.swipeCard).mockReturnValue(new Promise((r) => (saved = r)) as never);
  await act(async () => fireEvent.press(screen.getByLabelText('Got it')));
  expect(getRound().phase).toBe('end');
  expect(screen.queryByTestId('round-waiting')).toBeNull();
  expect(screen.getByTestId('round-card')).toBeTruthy();
  expect(getRound().end).toMatchObject({ name: 'Hamid', kind: 'more', counts: { reviewed: 2 } });
  // What needs the save waits for it: the tab's "round is done" work and going on to the next round.
  expect(onDone).not.toHaveBeenCalled();
  await act(async () => fireEvent.press(screen.getByTestId('round-card')));
  expect(onGoOn).not.toHaveBeenCalled();
  await act(async () => saved({ again: false, stage: 2 }));
  await flush();
  expect(onDone).toHaveBeenCalledTimes(1);
  expect(onGoOn).toHaveBeenCalledTimes(1);
});

test('the first round card of the day is still the streak card, and the day is marked when it shows', async () => {
  jest.mocked(api.fetchSummary).mockResolvedValue({ day: '2026-12-10', streakDays: 3 } as never);
  setRound([card(1), card(2)]);
  await render(<RoundScreen inTab />);
  await act(async () => fireEvent.press(screen.getByLabelText('Got it')));
  await flush();
  expect(await SecureStore.getItemAsync('lockwords.streakShown')).toBeNull(); // reading ahead marks nothing
  jest.mocked(api.swipeCard).mockImplementation(never);
  await act(async () => fireEvent.press(screen.getByLabelText('Got it')));
  expect(getRound().end).toMatchObject({ streakCard: true, streakDays: 3, big: true, bigStreak: true });
  await flush();
  expect(await SecureStore.getItemAsync('lockwords.streakShown')).toBe('2026-12-10');
});

test('a new word planted with the last swipe counts for the 50 words celebration', async () => {
  jest.mocked(api.fetchSummary).mockResolvedValue({ day: '2026-12-10', streakDays: 1 } as never);
  await SecureStore.setItemAsync('lockwords.streakShown', '2026-12-10'); // not the first card of the day
  jest.mocked(api.fetchMemory).mockResolvedValue({ byStage: [], new: 0, learning: 49, mastered: 0, gapsInDays: [] } as never);
  setRound([card(1), card(2, { stage: 0 })]);
  await render(<RoundScreen inTab />);
  await act(async () => fireEvent.press(screen.getByLabelText('Got it')));
  await flush();
  jest.mocked(api.swipeCard).mockImplementation(never);
  await act(async () => fireEvent.press(screen.getByLabelText('Got it')));
  expect(getRound().end).toMatchObject({ big: true, counts: { newWords: 1 } });
});

test('the last save fails: the card comes back and the round goes on, the round card is gone', async () => {
  setRound([card(1), card(2)]);
  await render(<RoundScreen inTab />);
  await act(async () => fireEvent.press(screen.getByLabelText('Got it')));
  await flush();
  jest.useFakeTimers();
  jest.mocked(api.swipeCard).mockRejectedValue(new Error('offline'));
  await act(async () => fireEvent.press(screen.getByLabelText('Got it')));
  expect(getRound().phase).toBe('end');
  await act(async () => jest.advanceTimersByTimeAsync(20000)); // the saver's tries
  jest.useRealTimers();
  await flush();
  expect(getRound()).toMatchObject({ phase: 'round', index: 1, end: null });
  expect(screen.getByTestId('review-card')).toBeTruthy();
});

test('a round of one item has nothing read ahead: the round card comes after its save, as before', async () => {
  let saved!: (v: unknown) => void;
  jest.mocked(api.swipeCard).mockReturnValue(new Promise((r) => (saved = r)) as never);
  setRound([card(1)]);
  await render(<RoundScreen inTab />);
  await act(async () => fireEvent.press(screen.getByLabelText('Got it')));
  expect(getRound().phase).toBe('round');
  expect(screen.getByTestId('round-waiting')).toBeTruthy();
  await act(async () => saved({ again: false, stage: 2 }));
  await flush();
  expect(getRound().phase).toBe('end');
});

test('item 126: a new word swiped Too easy is replaced, not planted, so the round card does not count it', () => {
  const log = [
    { key: 'a', cardId: 'a', kind: 'new' as const },
    { key: 'b', cardId: 'b', kind: 'new' as const, easy: true },
    { key: 'c', cardId: 'c', kind: 'review' as const },
  ];
  expect(countRound(log)).toMatchObject({ newWords: 1, reviewed: 1 });
});
