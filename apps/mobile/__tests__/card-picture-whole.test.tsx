import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { setRound } from '@/review/round-store';
import { resetReviewRules } from '@/review/rules';
import { resetSaves } from '@/review/saver';
import { colors } from '@/theme/theme';

// Hamid's bug of 2026-12-07: some card pictures were cut at the edges ("صباح الخير", the sunrise). A picture is
// 768 × 512 (3 : 2) and the card's picture box is another shape on most phones (taller on the front), so `cover` cut
// the sides off. The whole picture shows (`contain`), on a box of the pictures' own background so no band shows.
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), fetchReviewRules: jest.fn(async () => ({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] })) } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const hidden = { includeHiddenElements: true };
const card: ReviewCard & { imageUrl: string } = { id: 'c1', deckId: 'd1', deckTopic: 'Greetings', word: 'صباح الخير', translation: 'Good morning', example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true, imageUrl: 'https://example.test/sunrise.webp' };

beforeEach(() => {
  resetReviewRules();
  resetSaves();
  setRound([card]);
});

test('the picture is shown whole on both sides of the card, never cut', async () => {
  await render(<RoundScreen />);
  for (const side of [screen.getByTestId('card-front'), screen.getByTestId('card-back', hidden)]) {
    expect(within(side).getByTestId('card-image', hidden).props.contentFit).toBe('contain');
  }
});

test('the box behind a picture has the pictures’ own background, so the empty sides do not show as a band', async () => {
  await render(<RoundScreen />);
  const box = StyleSheet.flatten(within(screen.getByTestId('card-front')).getByTestId('card-picture').props.style);
  expect(box.backgroundColor).toBe(colors.pictureBackground);
  expect(colors.pictureBackground).toBe('#fbf7ee'); // PICTURE_BACKGROUND in apps/server/src/llm/deck-pictures.ts
});
