import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { itemsLeft } from "../test-utils/round";

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { isIntroDone } from '@/review/intro';
import { setRound } from '@/review/round-store';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => mockRouter, useLocalSearchParams: () => ({ id: 'd1' }) }));
jest.mock('@/auth/boot', () => ({ api: { fetchDeck: jest.fn(), removeCard: jest.fn(), removeDeck: jest.fn(), restoreCard: jest.fn(), fetchRound: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const reviewCard = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Ordering food', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: false });

beforeEach(() => {
  jest.clearAllMocks();
  setRound([]);
  jest.mocked(isIntroDone).mockResolvedValue(true);
});

test('the full-screen round has Close after the first round ever, and none in the first one', async () => {
  setRound([reviewCard(1), reviewCard(2)]);
  const first = await render(<RoundScreen />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Close' })).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(mockRouter.back).toHaveBeenCalled();
  first.unmount();
  jest.mocked(isIntroDone).mockResolvedValue(false);
  await render(<RoundScreen />);
  await waitFor(() => expect(itemsLeft()).toBe(2));
  expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
});
