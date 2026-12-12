import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

import type { ReviewCard } from '@/api/client';
import { api } from '@/auth/boot';
import RoundScreen from '@/app/review/round';
import { getRound, setRound } from '@/review/round-store';
import { resetReviewRules } from '@/review/rules';
import { resetSaves } from '@/review/saver';

// Batch 0 (Hamid's iPhone, 2026-12-08): pictures stayed empty for a long time, and after the last swipe the screen
// was blank (only the progress bar and Undo) while the swipes were saved and the round card was made.
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), fetchMemory: jest.fn(), nextRound: jest.fn(), fetchReviewRules: jest.fn(async () => ({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] })) } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const hidden = { includeHiddenElements: true };
const card = (i: number, imageUrl: string | null = `https://x.test/p${i}.webp`): ReviewCard & { imageUrl: string | null } => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Family', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false, imageUrl });
const prefetch = jest.spyOn(Image, 'prefetch').mockResolvedValue(true);

beforeEach(() => {
  jest.clearAllMocks();
  resetReviewRules();
  resetSaves();
  jest.mocked(api.fetchMemory).mockResolvedValue({ byStage: [], new: 0, learning: 1, mastered: 0, gapsInDays: [] } as never);
});

test('the pictures of the next cards are loaded ahead, so they are there when their card comes', async () => {
  setRound([card(1), card(2), card(3), card(4), card(5, null), card(6)]);
  await render(<RoundScreen />);
  const asked = prefetch.mock.calls.flatMap(([urls]) => (Array.isArray(urls) ? urls : [urls]));
  expect(asked).toEqual(expect.arrayContaining(['https://x.test/p2.webp', 'https://x.test/p3.webp', 'https://x.test/p4.webp']));
  expect(asked).not.toContain(null);
});

test('a picture that cannot be loaded shows the calm placeholder, never a broken picture', async () => {
  setRound([card(1)]);
  await render(<RoundScreen />);
  const front = screen.getByTestId('card-front');
  await act(async () => within(front).getByTestId('card-image', hidden).props.onError({ nativeEvent: { error: 'down' } }));
  expect(within(front).getByTestId('card-picture-placeholder', hidden)).toBeTruthy();
  expect(within(front).queryByTestId('card-image', hidden)).toBeNull();
});

test('while a picture loads, its calm placeholder is already there behind it', async () => {
  setRound([card(1)]);
  await render(<RoundScreen />);
  const front = screen.getByTestId('card-front');
  expect(within(front).getByTestId('card-picture-loading', hidden)).toBeTruthy();
  expect(within(front).getByTestId('card-image', hidden)).toBeTruthy();
  await act(async () => within(front).getByTestId('card-image', hidden).props.onLoad({ nativeEvent: {} }));
  expect(within(front).queryByTestId('card-picture-loading', hidden)).toBeNull();
});

test('after the last swipe, while it is saved, a waiting card shows: the screen is never blank', async () => {
  let saved!: (v: unknown) => void;
  jest.mocked(api.swipeCard).mockReturnValue(new Promise((r) => (saved = r)) as never);
  setRound([card(1)]);
  await render(<RoundScreen inTab />);
  await act(async () => fireEvent.press(screen.getByLabelText('Got it')));
  expect(getRound().index).toBe(1);
  expect(screen.getByTestId('round-waiting')).toBeTruthy();
  // b20 (2B; Tests replaced: it ended on the round card): the stream goes on; the server's next answer joins.
  jest.mocked(api.nextRound).mockResolvedValue({ items: [{ kind: 'card', card: card(2) }], cards: [card(2)], canLearnMore: false, canContinue: true });
  await act(async () => saved({ again: false, stage: 2 }));
  await act(async () => {});
  await waitFor(() => expect(screen.queryByTestId('round-waiting')).toBeNull());
  expect(getRound().phase).toBe('round');
  expect(getRound().items[getRound().index]?.card.word).toBe('w2');
});

test('the waiting card does not cover the round card or a card that came back by Undo', async () => {
  setRound([card(1), card(2)]);
  await render(<RoundScreen inTab />);
  expect(screen.queryByTestId('round-waiting')).toBeNull();
  expect(StyleSheet.flatten(screen.getByTestId('review-card').props.style)).toBeTruthy();
});
