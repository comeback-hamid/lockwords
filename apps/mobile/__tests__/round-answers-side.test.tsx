import { render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { setRound } from '@/review/round-store';

jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn(async () => ({ gotItBackInDays: [3], easyBackInDays: [3] })), fetchRoundItems: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

// A Persian phone mirrors a plain row: "← HARD" stood on the right, where a swipe means Got it (found 2026-12-15).
test('the answers under the card stand on the side of their swipe on a mirrored phone too', async () => {
  const card = { id: 'c1', deckId: 'd1', deckTopic: 'x', word: 'tip', translation: 't', example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true } as ReviewCard;
  setRound([{ kind: 'card', card }]);
  await render(<RoundScreen />);
  expect(StyleSheet.flatten(screen.getByTestId('round-answers').props.style as ViewStyle)?.direction).toBe('ltr');
});
