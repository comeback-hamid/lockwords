import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { play } from '@/feel';
import { setLanguage } from '@/i18n';
import { startFirstRound, takeTutorial } from '@/review/first-round';
import { nudgeOffset, nudgeOf } from '@/review/nudge';
import { resetSaves } from '@/review/saver';
import { TutorialDots, TutorialLayer } from '@/review/tutorial';
import { green, ink, tutorial } from '@/theme/theme';

// The new first-round tutorial (Hamid approved Figma T1 to T5 on 2026-12-14): no coach sheet and no Kai. One green tip
// with big text, a big arrow at the card's edge, the card that moves a little toward the swipe and springs back, waves
// around Undo, and five small step dots.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn(), fetchRoundItems: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => false), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('@/feel', () => ({ ...jest.requireActual('@/feel'), play: jest.fn() }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const flat = (s: unknown): ViewStyle & TextStyle => StyleSheet.flatten(s as StyleProp<ViewStyle & TextStyle>) ?? {};
const card = (i: number, word: string): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Eating out', word, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true });
const two = [card(1, 'leave a tip'), card(2, 'the bill')];

beforeEach(async () => {
  jest.clearAllMocks();
  resetSaves();
  takeTutorial();
  mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] });
  mockApi.fetchRoundItems.mockResolvedValue({ items: two.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards: two });
  expect(await startFirstRound()).toBe(true);
});

afterEach(async () => {
  await act(async () => setLanguage('en'));
});

test('the five tips, the step dots, and no Kai anywhere until the tutorial is over', async () => {
  await render(<RoundScreen />);
  const noKai = () => {
    expect(screen.queryByTestId('kai-canvas')).toBeNull();
    expect(screen.queryByTestId('tutorial-panel')).toBeNull();
    expect(screen.queryByText(/Kai/)).toBeNull();
    expect(screen.queryByText(/STEP/)).toBeNull();
  };
  expect(screen.getByTestId('tutorial-tip')).toHaveTextContent('Tap the card\nto flip');
  expect(screen.getByTestId('tutorial-tap-ring')).toBeOnTheScreen();
  expect(screen.queryByTestId('tutorial-hint')).toBeNull(); // no arrow on the tap step
  expect(flat(screen.getByTestId('tutorial-dot-1').props.style).width).toBeGreaterThan(flat(screen.getByTestId('tutorial-dot-2').props.style).width as number);
  noKai();
  await fireEvent.press(screen.getByTestId('review-card'));

  expect(screen.getByTestId('tutorial-tip')).toHaveTextContent('Swipe left\nif it’s hard');
  expect(flat(screen.getByTestId('tutorial-dot-2').props.style).width).toBeGreaterThan(flat(screen.getByTestId('tutorial-dot-1').props.style).width as number);
  noKai();
  await fireEvent.press(screen.getByRole('button', { name: 'Swipe left' }));

  expect(screen.getByTestId('tutorial-tip')).toHaveTextContent('Swipe right\nif it’s easy');
  noKai();
  await fireEvent.press(screen.getByRole('button', { name: 'Swipe right' }));

  expect(screen.getByTestId('tutorial-tip')).toHaveTextContent('Swipe up\nif it’s too easy');
  noKai();
  await fireEvent.press(screen.getByRole('button', { name: 'Swipe up' }));

  expect(screen.getByTestId('tutorial-tip')).toHaveTextContent('Tap to go back');
  expect(screen.getByTestId('undo-waves')).toBeOnTheScreen();
  expect(screen.queryByTestId('tutorial-hint')).toBeNull();
  noKai();
  // No Kai pop: the steps are not Kai's messages any more.
  expect(jest.mocked(play).mock.calls.filter(([s]) => s === 'pop')).toHaveLength(0);
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));

  expect(screen.queryByTestId('tutorial-tip')).toBeNull();
  expect(screen.queryByTestId('tutorial-dots')).toBeNull();
  expect(screen.queryByTestId('undo-waves')).toBeNull();
});

test('the swipe labels stay under the card during the tutorial', async () => {
  await render(<RoundScreen />);
  expect(screen.getByTestId('hint-hard')).toBeOnTheScreen();
  expect(screen.getByTestId('hint-tooEasy')).toBeOnTheScreen();
  expect(screen.getByTestId('hint-gotIt')).toBeOnTheScreen();
});

test('the tip: forest green, cream text, Mona Sans SemiBold 28/33, radius 18', async () => {
  await render(<TutorialLayer step={2} onMove={() => {}} />);
  const tip = screen.getByTestId('tutorial-tip');
  const box = flat(tip.props.style);
  expect(box.backgroundColor).toBe(green.forest);
  expect(box.borderRadius).toBe(18);
  const text = flat(screen.getByText('Swipe left\nif it’s hard').props.style);
  expect(text.color).toBe(ink.onGreen);
  expect(text.fontFamily).toBe('MonaSans_600SemiBold');
  expect(text.fontSize).toBe(28);
  expect(text.lineHeight).toBe(33);
  expect(screen.getByTestId('tutorial-tip-pointer')).toBeOnTheScreen();
});

test('the big arrow: an 88 pt green circle at the left edge, the right edge, the top', async () => {
  const placeOf = () => {
    let place = screen.getByTestId('tutorial-hint').parent;
    while (place && flat(place.props.style).position !== 'absolute') place = place.parent;
    return flat(place?.props.style);
  };
  const view = await render(<TutorialLayer step={2} onMove={() => {}} />);
  const arrow = flat(screen.getByTestId('tutorial-hint').props.style);
  expect(arrow.width).toBe(tutorial.arrow);
  expect(arrow.width).toBe(88);
  expect(arrow.backgroundColor).toBe(green.forest);
  expect(placeOf().left).toBeDefined();
  expect(placeOf().right).toBeUndefined();
  await view.rerender(<TutorialLayer step={3} onMove={() => {}} />);
  expect(placeOf().right).toBeDefined();
  expect(placeOf().left).toBeUndefined();
  await view.rerender(<TutorialLayer step={4} onMove={() => {}} />);
  expect(placeOf().top).toBe(0);
});

test('a right-to-left app language never flips the swipes: left stays left', async () => {
  await act(async () => setLanguage('fa'));
  await render(<TutorialLayer step={2} onMove={() => {}} />);
  let place = screen.getByTestId('tutorial-hint').parent;
  while (place && flat(place.props.style).position !== 'absolute') place = place.parent;
  const box = flat(place?.props.style);
  expect(box.left).toBeDefined();
  expect(box.direction).toBe('ltr');
  expect(nudgeOf(2)).toBe('hard');
  expect(nudgeOffset('hard', 1).x).toBeLessThan(0);
});

test('five dots, the current one long', async () => {
  await render(<TutorialDots step={3} />);
  const w = [1, 2, 3, 4, 5].map((n) => flat(screen.getByTestId(`tutorial-dot-${n}`).props.style).width as number);
  expect(w[2]).toBeGreaterThan(w[0]!);
  expect(new Set([w[0], w[1], w[3], w[4]]).size).toBe(1);
});

test('the nudge: about 38 pt toward the swipe with a 4° tilt, up 36 pt, a 28° turn for the tap', () => {
  expect(nudgeOf(1)).toBe('flip');
  expect(nudgeOf(3)).toBe('got_it');
  expect(nudgeOf(4)).toBe('too_easy');
  expect(nudgeOf(5)).toBeNull();
  expect(nudgeOffset('hard', 1)).toEqual({ x: -38, y: 0, rotate: -4, rotateY: 0 });
  expect(nudgeOffset('got_it', 1)).toEqual({ x: 38, y: 0, rotate: 4, rotateY: 0 });
  expect(nudgeOffset('too_easy', 1)).toEqual({ x: 0, y: -36, rotate: 0, rotateY: 0 });
  expect(nudgeOffset('flip', 1)).toEqual({ x: 0, y: 0, rotate: 0, rotateY: -28 });
  expect(nudgeOffset(null, 1)).toEqual({ x: 0, y: 0, rotate: 0, rotateY: 0 });
  expect(nudgeOffset('got_it', 0)).toEqual({ x: 0, y: 0, rotate: 0, rotateY: 0 }); // at rest: no 3D, no move
});
