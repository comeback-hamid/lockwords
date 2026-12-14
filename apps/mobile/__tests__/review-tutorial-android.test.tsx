import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, Vibration } from 'react-native';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { startFirstRound, takeTutorial } from '@/review/first-round';
import { resetSaves } from '@/review/saver';

// Round 3, part E: on Android the Hard swipe says "home screen" (Android has no lock screen widgets).
// The tutorial's Hard step said the same as the stamp (found on the round-3 Android APK, 2026-12-05). Since the new
// tutorial (Figma T2, Hamid 2026-12-14) its tip names no place at all: "Swipe left if it's hard". It still never says
// lock screen on Android.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => mockRouter, useLocalSearchParams: () => ({ tutorial: '1' }) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn(), fetchRoundItems: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => false), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (i: number, word: string): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Eating out', word, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true });
const two = [card(1, 'leave a tip'), card(2, 'the bill')];

beforeEach(async () => {
  jest.clearAllMocks();
  resetSaves();
  takeTutorial();
  jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {});
  mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] });
  mockApi.fetchRoundItems.mockResolvedValue({ items: two.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards: two });
  expect(await startFirstRound()).toBe(true);
});

test('Android: the Hard step names no lock screen', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await render(<RoundScreen />);
  await fireEvent.press(screen.getByTestId('review-card'));
  expect(screen.getByTestId('tutorial-tip')).toHaveTextContent('Swipe left\nif it’s hard');
  expect(screen.queryByText(/lock screen/i, { includeHiddenElements: true })).toBeNull();
});
