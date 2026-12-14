import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { setClient } from '@/analytics';
import { forgetTutorialStep, noteTutorialStep } from '@/analytics/tutorial';
import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { startFirstRound, takeTutorial } from '@/review/first-round';
import { resetSaves } from '@/review/saver';

// The first-round tutorial's analytics (2026-12-14): each step shown, and done with its seconds. Set up as
// tutorial-tips.test.tsx.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn(), fetchRoundItems: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => false), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('@/feel', () => ({ ...jest.requireActual('@/feel'), play: jest.fn() }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (i: number, word: string): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Eating out', word, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true });
const two = [card(1, 'leave a tip'), card(2, 'the bill')];

let events: [string, unknown?][] = [];
beforeEach(() => {
  jest.clearAllMocks();
  forgetTutorialStep();
  events = [];
  setClient({ capture: (event, props) => void events.push([event, props]), identify: () => {}, reset: () => {} });
});
afterEach(() => setClient(null));

test('a step is done when the next one shows, with its seconds; the same step again says nothing', () => {
  noteTutorialStep(0, 0); // no tutorial
  noteTutorialStep(1, 1000);
  noteTutorialStep(1, 1500);
  noteTutorialStep(2, 4200);
  noteTutorialStep(0, 5000); // the tutorial ended
  expect(events).toEqual([
    ['tutorial_step_shown', { step: 1 }],
    ['tutorial_step_done', { step: 1, seconds: 3.2 }],
    ['tutorial_step_shown', { step: 2 }],
    ['tutorial_step_done', { step: 2, seconds: 0.8 }],
  ]);
});

test('the real tutorial: five steps shown and done, in order', async () => {
  resetSaves();
  takeTutorial();
  mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] });
  mockApi.fetchRoundItems.mockResolvedValue({ items: two.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards: two });
  expect(await startFirstRound()).toBe(true);
  await render(<RoundScreen />);
  await fireEvent.press(screen.getByTestId('review-card'));
  await fireEvent.press(screen.getByRole('button', { name: 'Swipe left' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Swipe right' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Swipe up' }));
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Undo' })));
  const steps = events.filter(([e]) => e.startsWith('tutorial_')).map(([e, p]) => `${e}:${(p as { step: number }).step}`);
  expect(steps).toEqual([1, 2, 3, 4, 5].flatMap((n) => [`tutorial_step_shown:${n}`, `tutorial_step_done:${n}`]));
});
