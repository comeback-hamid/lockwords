import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { getRound, setRound } from '@/review/round-store';
import { resetSaves } from '@/review/saver';
import type { QuickCheck, RoundItem } from '@/review/types';

// Hamid, 2026-12-09 (answer to the build 12 question on practice timing): the result stays 1 s (right) or 1.5 s
// (wrong), "BUT the learner can also swipe to move on right away, without waiting for the timer".
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/review/speak', () => ({ ...jest.requireActual('@/review/speak'), sayWord: jest.fn() }));
jest.mock('@/feel', () => ({ ...jest.requireActual('@/feel'), tap: jest.fn(), play: jest.fn(), prepareSounds: jest.fn() }));
// The finger's swipe of the card on top, handed to the test: `mockSwipeTop()` is a swipe that passed the edge.
let mockSwipeTop: () => void = () => {};
jest.mock('@/review/use-swipe', () => {
  const actual = jest.requireActual('@/review/use-swipe');
  return {
    ...actual,
    useSwipe: (options: { enabled: boolean; onSwipe: (d: string) => void }) => {
      if (options.enabled) mockSwipeTop = () => options.onSwipe('got_it');
      return actual.useSwipe(options);
    },
  };
});

const mockApi = jest.mocked(api);
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false });
const quiz = (i: number): QuickCheck => ({ id: `k${i}`, cardId: `c${i}`, type: 'meaning', prompt: 'What does it mean?', word: `w${i}`, options: [`t${i}`, 'x', 'y'], answer: 0, optionsIn: 'native' });
const later = (i: number): RoundItem => ({ kind: 'check', check: quiz(i), card: card(i), practice: true });
const wait = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));

beforeEach(() => {
  jest.clearAllMocks();
  resetSaves();
  mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [], easyBackInDays: [] });
  mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 1 });
});

test('after a right answer a swipe goes on at once; the timer does not skip the next item', async () => {
  setRound([later(1), later(2), card(3)]);
  await render(<RoundScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 't1' }));
  expect(getRound().index).toBe(0);
  await act(async () => mockSwipeTop());
  expect(getRound().index).toBe(1);
  expect(mockApi.answerCheck).toHaveBeenCalledTimes(1); // the answer is saved once; the swipe is not a skip
  expect(mockApi.answerCheck).toHaveBeenCalledWith('k1', 0);
  await wait(1300);
  expect(getRound().index).toBe(1);
});

test('after a wrong answer a swipe goes on at once too', async () => {
  mockApi.answerCheck.mockResolvedValue({ correct: false, stage: 1 });
  setRound([later(1), card(2)]);
  await render(<RoundScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'x' }));
  await act(async () => mockSwipeTop());
  expect(getRound().index).toBe(1);
  expect(screen.getByText('w2')).toBeOnTheScreen();
});

test('the line under an answered check says it can be swiped on', async () => {
  setRound([later(1), card(2)]);
  await render(<RoundScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 't1' }));
  expect(screen.getByText('Swipe to go on')).toBeOnTheScreen();
});
