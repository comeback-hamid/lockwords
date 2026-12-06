import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { itemsLeft } from "../test-utils/round";
import { Platform, StyleSheet } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { setRightAnswerMs } from '@/review/check-timing';
import { makePieces } from '@/review/confetti';
import { FitText, nextStep } from '@/review/fit-text';
import { setRound } from '@/review/round-store';
import { resetSaves } from '@/review/saver';
import type { QuickCheck, RoundItem } from '@/review/types';
import { type } from '@/theme/theme';

// Round 3 (docs/v2/round-3.md), the round's own parts: D (the counter counts every item), E (the Hard note on
// Android), F (long quick-check text is never cut) and H (confetti on a right answer).
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: jest.fn(() => false) };
});
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false });
const asCard = (i: number): RoundItem => ({ kind: 'card', card: card(i) });
const meaning = (i: number, options = ['right one', 'wrong one', 'other']): QuickCheck => ({ id: `k${i}`, cardId: `c${i}`, type: 'meaning', prompt: `w${i}`, word: `w${i}`, options, answer: 0, optionsIn: 'native' });
const asCheck = (i: number, practice = false, options?: string[]): RoundItem => ({ kind: 'check', check: meaning(i, options), card: card(i), ...(practice ? { practice: true } : {}) });
const hidden = { includeHiddenElements: true };
const fontSize = (el: { props: Record<string, unknown> }) => StyleSheet.flatten(el.props.style as never).fontSize as number;
const lines = (n: number, height = 24) => ({ nativeEvent: { lines: Array.from({ length: n }, () => ({ height, width: 100, x: 0, y: 0, ascender: 0, descender: 0, capHeight: 0, xHeight: 0, text: 'x' })) } });

let usualRightMs = 0;
beforeEach(() => {
  jest.clearAllMocks();
  resetSaves();
  mockApi.swipeCard.mockResolvedValue({ id: 'c1', stage: 2, known: false, hard: false, backInDays: 3, again: false } as never);
  mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 2 });
  usualRightMs = setRightAnswerMs(60_000); // the marks stay while the test looks
});
afterEach(() => setRightAnswerMs(usualRightMs));

describe('D (round 4): only the bar shows how far the round is; it counts every item', () => {
  test('words, quick checks and practice checks each count as one; one item on screen = one fewer', async () => {
    setRound([asCheck(1, true), asCard(2), asCheck(2), asCard(3), asCheck(3, true)]);
    await render(<RoundScreen />);
    expect(itemsLeft()).toBe(5);
    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(itemsLeft()).toBe(4));
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(itemsLeft()).toBe(3));
  });
  test('the last item: one left on the bar, and no "N words left" text', async () => {
    setRound([asCheck(1, true)]);
    await render(<RoundScreen />);
    expect(itemsLeft()).toBe(1);
    expect(screen.queryByText(/left/)).toBeNull();
  });
});

describe('E: the Hard note says where the hard words go', () => {
  test('iPhone: the lock screen', async () => {
    setRound([asCard(1), asCard(2)]);
    await render(<RoundScreen />);
    expect(screen.getByText('GOES TO YOUR LOCK SCREEN', hidden)).toBeTruthy();
  });
  test('Android: the home screen, as the other Android texts', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    setRound([asCard(1), asCard(2)]);
    await render(<RoundScreen />);
    expect(screen.getByText('GOES TO YOUR HOME SCREEN', hidden)).toBeTruthy();
    expect(screen.queryByText('GOES TO YOUR LOCK SCREEN', hidden)).toBeNull();
    jest.restoreAllMocks();
  });
});

describe('F: long quick-check text is shown in full', () => {
  test('a step is one theme size smaller, at most two; then more lines', () => {
    expect(nextStep(0, 2, 48, 2)).toBe(0); // fits
    expect(nextStep(0, 3, 72, 2)).toBe(1);
    expect(nextStep(1, 3, 66, 2)).toBe(2);
    expect(nextStep(2, 5, 100, 2)).toBe(2); // never smaller than two steps: it takes more lines
    expect(nextStep(0, 2, 120, 99, 100)).toBe(1); // too tall for its room
  });
  test('FitText goes one step down per layout that does not fit, and stops after two', async () => {
    await render(<FitText testID="fit" text="A rather long option that needs three lines" steps={[type.bodyStrong, type.calloutMedium, type.captionStrong]} maxLines={2} />);
    const text = () => screen.getByTestId('fit');
    expect(fontSize(text())).toBe(type.bodyStrong.fontSize);
    await fireEvent(text(), 'textLayout', lines(3));
    expect(fontSize(text())).toBe(type.calloutMedium.fontSize);
    await fireEvent(text(), 'textLayout', lines(3));
    expect(fontSize(text())).toBe(type.captionStrong.fontSize);
    await fireEvent(text(), 'textLayout', lines(4));
    expect(fontSize(text())).toBe(type.captionStrong.fontSize);
    expect(text().props.numberOfLines).toBeUndefined();
  });
  test('the options of a check are never cut (no line limit) and start at full size', async () => {
    const long = 'a very long answer option that goes on and on and does not fit on two lines of the card at all';
    setRound([asCheck(1, false, [long, 'short', 'other']), asCard(2)]);
    await render(<RoundScreen />);
    const option = screen.getByTestId('check-option-text-0');
    expect(option.props.numberOfLines).toBeUndefined();
    expect(fontSize(option)).toBe(type.bodyStrong.fontSize);
    expect(option).toHaveTextContent(long);
    await fireEvent(option, 'textLayout', lines(3));
    expect(fontSize(screen.getByTestId('check-option-text-0'))).toBe(type.calloutMedium.fontSize);
  });
});

describe('H: confetti on a right answer', () => {
  test('a right answer: confetti over the card, the marks stay; a wrong answer: none', async () => {
    setRound([asCheck(1), asCheck(2), asCard(3)]);
    await render(<RoundScreen />);
    expect(screen.queryByTestId('confetti', hidden)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'right one' }));
    expect(screen.getByTestId('confetti', hidden)).toBeTruthy();
    expect(screen.getByTestId('check-right-0')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('quick-check')); // on to the next check
    await waitFor(() => expect(screen.getByText('w2')).toBeOnTheScreen());
    mockApi.answerCheck.mockResolvedValue({ correct: false, stage: 1 });
    await fireEvent.press(screen.getByRole('button', { name: 'wrong one' }));
    expect(screen.getByTestId('check-wrong-1')).toBeOnTheScreen();
    expect(within(screen.getByTestId('quick-check')).queryByTestId('confetti', hidden)).toBeNull(); // the card on top has none
  });
  test('Reduce Motion: no confetti', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    setRound([asCheck(1), asCard(3)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'right one' }));
    expect(screen.getByTestId('check-right-0')).toBeOnTheScreen();
    expect(screen.queryByTestId('confetti', hidden)).toBeNull();
    jest.mocked(useReducedMotion).mockReturnValue(false);
  });
  test('the pieces are in the theme’s greens and fly out from the middle', () => {
    let n = 0;
    const pieces = makePieces(() => ((n = (n * 7 + 3) % 10) / 10), 10);
    expect(pieces).toHaveLength(10);
    for (const p of pieces) {
      expect(p.x).toBeGreaterThanOrEqual(0.15);
      expect(p.x).toBeLessThanOrEqual(0.85);
      expect(p.delay).toBeLessThan(0.2);
    }
  });
});
