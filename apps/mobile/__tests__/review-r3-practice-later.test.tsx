import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { itemsLeft } from "../test-utils/round";

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { getRound, practiceLater, setRound, swiped, undone } from '@/review/round-store';
import { resetSaves } from '@/review/saver';
import { itemId, type QuickCheck, type RoundItem } from '@/review/types';

// Round 3, part G (docs/v2/round-3.md; contract: docs/v2/contract.md `SwipeResult.practiceLater`): a word swiped
// Got it comes back later in the same round as a practice check, after at least 3 other items.
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false });
const later = (i: number): RoundItem => {
  const check: QuickCheck = { id: `k${i}`, cardId: `c${i}`, type: 'meaning', prompt: 'What does it mean?', word: `w${i}`, options: [`t${i}`, 'x', 'y'], answer: 0, optionsIn: 'native' };
  return { kind: 'check', check, card: card(i), practice: true };
};
const ids = () => getRound().items.map(itemId);
const saved = (over: object = {}) => ({ id: 'c1', stage: 2, known: false, hard: false, backInDays: 3, again: false, ...over });

beforeEach(() => {
  jest.clearAllMocks();
  resetSaves();
  mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [], easyBackInDays: [] });
  mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 3 });
});

describe('the round keeps the practice check', () => {
  test('it comes after 3 other items', () => {
    setRound([1, 2, 3, 4, 5, 6].map(card));
    swiped(); // c1, Got it
    practiceLater(later(1), 'c1');
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'c4', 'check:k1', 'c5', 'c6']);
  });
  test('fewer than 3 items left: at the end', () => {
    setRound([1, 2, 3].map(card));
    swiped();
    practiceLater(later(1), 'c1');
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'check:k1']);
  });
  test('the answer came late (the learner went on): still 3 items after the word, never behind the current item', () => {
    setRound([1, 2, 3, 4, 5, 6, 7].map(card));
    swiped();
    swiped();
    swiped(); // the learner is on c4 when the answer for c1 comes
    practiceLater(later(1), 'c1');
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'c4', 'check:k1', 'c5', 'c6', 'c7']);
    swiped();
    swiped();
    swiped();
    swiped(); // on c7
    practiceLater(later(5), 'c5');
    expect(ids().slice(getRound().index)).toEqual(['c7', 'check:k5']);
  });
  test('a check already in the round is not added twice', () => {
    setRound([1, 2, 3, 4, 5].map(card));
    swiped();
    practiceLater(later(1), 'c1');
    practiceLater(later(1), 'c1');
    expect(ids().filter((i) => i === 'check:k1')).toHaveLength(1);
  });
  test('Undo of the Got it swipe takes the practice check out again', () => {
    setRound([1, 2, 3, 4, 5].map(card));
    swiped();
    practiceLater(later(1), 'c1');
    undone(card(1));
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'c4', 'c5']);
    expect(getRound().index).toBe(0);
  });
  test('Undo of another swipe leaves it where it is', () => {
    setRound([1, 2, 3, 4, 5, 6].map(card));
    swiped();
    practiceLater(later(1), 'c1');
    swiped(); // c2
    undone(card(2));
    expect(ids()).toContain('check:k1');
  });
});

describe('the round screen', () => {
  test('Got it with practiceLater: the practice check shows after 3 other words', async () => {
    setRound([1, 2, 3, 4, 5].map(card));
    mockApi.swipeCard.mockImplementation(async (id: string) => (id === 'c1' ? { ...saved(), practiceLater: later(1) } : saved({ id })) as never);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(ids()).toContain('check:k1'));
    expect(itemsLeft()).toBe(5);
    for (const word of ['w2', 'w3', 'w4']) {
      await waitFor(() => expect(screen.getByText(word)).toBeOnTheScreen());
      await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    }
    await waitFor(() => expect(screen.getByText('PICK THE MEANING')).toBeOnTheScreen());
    expect(screen.getByText('w1')).toBeOnTheScreen();
  });
  test('Hard brings no practice check', async () => {
    setRound([1, 2, 3].map(card));
    mockApi.swipeCard.mockResolvedValue(saved() as never);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Hard' }));
    await waitFor(() => expect(mockApi.swipeCard).toHaveBeenCalled());
    expect(ids().some((i) => i.startsWith('check:'))).toBe(false);
  });
});
