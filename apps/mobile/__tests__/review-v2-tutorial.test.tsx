import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { itemsLeft } from "../test-utils/round";
import * as Haptics from 'expo-haptics';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { startFirstRound, takeTutorial } from '@/review/first-round';
import { markIntroDone } from '@/review/intro';
import { getRound, setRound } from '@/review/round-store';
import { resetSaves } from '@/review/saver';
import { allowedMove } from '@/review/swipe';

// The first-round tutorial (Figma O12a to O12e, docs/v2/behavior.md "First review tutorial").
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: { tutorial?: string } = {};
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn(), fetchRoundItems: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => false), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

// Round 5, part B: each step is Kai's new message, with a soft tap (it was a short `Vibration.vibrate`).
const softTaps = () => jest.mocked(Haptics.impactAsync).mock.calls.filter(([style]) => style === Haptics.ImpactFeedbackStyle.Soft).length;
const mockApi = jest.mocked(api);
const card = (i: number, word: string): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Eating out', word, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true });
const two = [card(1, 'leave a tip'), card(2, 'the bill')];
const hidden = { includeHiddenElements: true };

beforeEach(async () => {
  jest.clearAllMocks();
  mockParams = {};
  resetSaves();
  takeTutorial(); // forget a flag left by another test
  mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] });
  mockApi.swipeCard.mockResolvedValue({ id: 'c1', stage: 2, known: false, hard: false, backInDays: 3, again: false });
  mockApi.fetchRoundItems.mockResolvedValue({ items: two.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards: two });
  expect(await startFirstRound()).toBe(true);
});

test('startFirstRound loads the round and sets the flag once', () => {
  expect(getRound().cards.map((c) => c.word)).toEqual(['leave a tip', 'the bill']);
  expect(takeTutorial()).toBe(true);
  expect(takeTutorial()).toBe(false);
});

test('startFirstRound says false when the round cannot be loaded', async () => {
  mockApi.fetchRoundItems.mockRejectedValue(new Error('down'));
  expect(await startFirstRound()).toBe(false);
  expect(takeTutorial()).toBe(false);
});

test('five steps on the first card; nothing is sent; the card is in the round at the end', async () => {
  await render(<RoundScreen />);
  // Step 1: tap the card. No hint row, no Undo.
  expect(screen.getByText('STEP 1 OF 5')).toBeOnTheScreen();
  expect(screen.getByText('Tap the card')).toBeOnTheScreen();
  expect(screen.getByText('See what it means.')).toBeOnTheScreen();
  expect(screen.getByText('Kai waits until you do it')).toBeOnTheScreen();
  expect(softTaps()).toBe(1);
  expect(screen.queryByRole('button', { name: 'Got it' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  await fireEvent.press(screen.getByTestId('review-card'));

  // Step 2: swipe left. A tap on the card does not flip it back. V3 batch 1 (Hamid's yes, 2026-12-08): the first round
  // has no round Kai button (it is full screen, with no Kai tab to open), so nothing can lead away.
  expect(screen.getByText('STEP 2 OF 5')).toBeOnTheScreen();
  // V3 batch 2 (Hamid's overnight go-ahead, 2026-12-08; docs/product.md 7.0 "Swipe lesson"): the titles say more / less review.
  expect(screen.getByText('Swipe left: more review')).toBeOnTheScreen();
  expect(screen.getByText('You see it more often. It goes to your lock screen.')).toBeOnTheScreen();
  expect(softTaps()).toBe(2);
  await fireEvent.press(screen.getByTestId('review-card'));
  expect(screen.getByText('STEP 2 OF 5')).toBeOnTheScreen();
  expect(screen.getByTestId('card-back')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Make a sentence with Kai' })).toBeNull();
  expect(mockRouter.push).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Swipe left' }));

  // Step 3: swipe right. The same card is back.
  expect(screen.getByText('STEP 3 OF 5')).toBeOnTheScreen();
  expect(screen.getByText('Swipe right: less review')).toBeOnTheScreen();
  expect(screen.getByText('You see it less often.')).toBeOnTheScreen();
  expect(itemsLeft()).toBe(2);
  await fireEvent.press(screen.getByRole('button', { name: 'Swipe right' }));

  // Step 4: swipe up.
  expect(screen.getByText('STEP 4 OF 5')).toBeOnTheScreen();
  expect(screen.getByText('Swipe up: Too easy')).toBeOnTheScreen();
  expect(screen.getByText('It leaves your deck. A harder word takes its place.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Swipe up' }));

  // Step 5: Undo, with a ring around it.
  expect(screen.getByText('STEP 5 OF 5')).toBeOnTheScreen();
  expect(screen.getByText('Tap Undo')).toBeOnTheScreen();
  expect(screen.getByText('It brings the last card back. Try it now.')).toBeOnTheScreen();
  expect(screen.getByTestId('undo-ring')).toBeOnTheScreen();
  expect(softTaps()).toBe(5);
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));

  // The tutorial is over: the first card is the current card, on its front, with the normal hint row.
  await waitFor(() => expect(screen.queryByText('STEP 5 OF 5')).toBeNull());
  expect(screen.getByTestId('card-front')).toBeOnTheScreen();
  expect(screen.getByText('leave a tip')).toBeOnTheScreen();
  expect(itemsLeft()).toBe(2);
  expect(screen.getByRole('button', { name: 'Got it' })).toBeOnTheScreen();
  expect(screen.queryByTestId('undo-ring')).toBeNull();
  expect(getRound().index).toBe(0);
  expect(mockApi.swipeCard).not.toHaveBeenCalled();
  expect(mockApi.undoSwipe).not.toHaveBeenCalled();
});

test('the route parameter tutorial=1 starts the tutorial too (onboarding opens the round like this)', async () => {
  takeTutorial();
  setRound(two);
  mockParams = { tutorial: '1' };
  await render(<RoundScreen />);
  expect(screen.getByText('STEP 1 OF 5')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
});

test('a step takes only its own move', () => {
  expect(allowedMove('hard', 'hard')).toBe('hard');
  expect(allowedMove('got_it', 'hard')).toBeNull();
  expect(allowedMove('too_easy', 'got_it')).toBeNull();
  expect(allowedMove('too_easy', null)).toBe('too_easy'); // no tutorial: every move counts
  expect(allowedMove(null, 'hard')).toBeNull();
});

test('without the flag the round has no tutorial', async () => {
  takeTutorial();
  await render(<RoundScreen />);
  expect(screen.queryByText('STEP 1 OF 5')).toBeNull();
  expect(screen.getByRole('button', { name: 'Got it' })).toBeOnTheScreen();
});

test('the first round ends on the Review tab, marked as done (no hard-words, trial or paywall screens)', async () => {
  takeTutorial();
  setRound([two[0]!]);
  await render(<RoundScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/review'), { timeout: 3000 });
  expect(markIntroDone).toHaveBeenCalled();
  expect(screen.queryByText('x', hidden)).toBeNull();
});
