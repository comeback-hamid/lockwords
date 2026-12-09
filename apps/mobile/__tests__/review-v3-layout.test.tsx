import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { takeKaiStart } from '@/kai-tab/start';
import { deleteItemAsync } from '@/platform/key-store';
import { setRound } from '@/review/round-store';
import { resetReviewRules } from '@/review/rules';
import { resetSaves } from '@/review/saver';
import { sayWord } from '@/review/speak';
import { loadWordSound, resetWordSound, WORD_SOUND_KEY } from '@/review/word-sound';
import { green, ochre, terra } from '@/theme/theme';

// V3 batch 1 (docs/product.md 7.0 "Review screen layout"; Figma Review page, R1 to R5): the top bar with the streak
// flame, the second row (Undo · "<deck> deck ›" · speaker), the speaker on/off, the filled stamps and the round Kai
// button on the card back.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => mockRouter }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), fetchReviewRules: jest.fn(), fetchSummary: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/speak', () => ({ sayWord: jest.fn(), loadVoice: jest.fn(), warmUpSpeech: jest.fn() }));
const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockStore.set(k, v),
  deleteItemAsync: async (k: string) => void mockStore.delete(k),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (i: number, word: string): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Your job interview', word, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true });
const hidden = { includeHiddenElements: true };
const next = (text: string) => waitFor(() => expect(screen.getByText(text)).toBeOnTheScreen(), { timeout: 3000 });

beforeEach(async () => {
  jest.clearAllMocks();
  await deleteItemAsync(WORD_SOUND_KEY);
  resetReviewRules();
  resetSaves();
  resetWordSound();
  takeKaiStart();
  mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] });
  mockApi.swipeCard.mockResolvedValue({ id: 'c1', stage: 1, known: false, hard: false, backInDays: 3, again: false });
  mockApi.fetchSummary.mockResolvedValue({ day: '2026-12-08', streakDays: 4 } as never);
  setRound([card(1, 'tip'), card(2, 'the bill'), card(3, 'order')]);
});

describe('top bar', () => {
  test('the streak flame shows the streak days at the end of the progress row', async () => {
    await render(<RoundScreen inTab />);
    await waitFor(() => expect(within(screen.getByTestId('round-streak')).getByText('4')).toBeOnTheScreen());
  });

  // Figma V3 O13a (audit 2026-12-09): before Day 1 is done the flame shows 0.
  test('a streak of 0: the flame with 0', async () => {
    mockApi.fetchSummary.mockResolvedValue({ day: '2026-12-08', streakDays: 0 } as never);
    await render(<RoundScreen inTab />);
    await waitFor(() => expect(within(screen.getByTestId('round-streak')).getByText('0')).toBeOnTheScreen());
  });

  test('no server: no flame', async () => {
    mockApi.fetchSummary.mockRejectedValue(new Error('offline'));
    await render(<RoundScreen inTab />);
    await waitFor(() => expect(mockApi.fetchSummary).toHaveBeenCalled());
    expect(screen.queryByTestId('round-streak')).toBeNull();
  });

  test('the deck name is a quiet link, "<name> deck", that opens the deck word list; no chip on the card', async () => {
    await render(<RoundScreen inTab />);
    await fireEvent.press(screen.getByRole('link', { name: 'Your job interview deck' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/deck/d1');
    expect(screen.getAllByText(/Your job interview/)).toHaveLength(1);
  });
});

describe('speaker on/off', () => {
  // Build 12 feedback, items 88 and 89: the card that shows says its word, never the card that left.
  test('on by default: each card says its own word as it shows', async () => {
    await render(<RoundScreen inTab />);
    expect(screen.getByRole('switch', { name: 'Word sound' })).toBeChecked();
    await waitFor(() => expect(sayWord).toHaveBeenCalledWith('tip', undefined));
    expect(sayWord).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await next('the bill');
    await waitFor(() => expect(sayWord).toHaveBeenLastCalledWith('the bill', undefined));
    expect(sayWord).toHaveBeenCalledTimes(2); // the swipe itself said nothing
  });

  test('a practice card says its word too; fill the gap does not (the word is the answer)', async () => {
    const check = (type: 'meaning' | 'gap') => ({ id: `q-${type}`, cardId: 'c1', type, prompt: type === 'gap' ? 'Leave a ___.' : 'tip', word: 'tip', options: ['a', 'b'], answer: 0, optionsIn: 'native' as const });
    setRound([{ kind: 'check', check: check('meaning'), card: card(1, 'tip') }]);
    await render(<RoundScreen inTab />);
    await waitFor(() => expect(sayWord).toHaveBeenCalledWith('tip', undefined));
    jest.mocked(sayWord).mockClear();
    setRound([{ kind: 'check', check: check('gap'), card: card(1, 'tip') }]);
    await waitFor(() => expect(screen.getByText(/Leave a/)).toBeOnTheScreen());
    await new Promise((r) => setTimeout(r, 50));
    expect(sayWord).not.toHaveBeenCalled();
  });

  test('off: a swipe is silent, and the choice is kept for the next round', async () => {
    await render(<RoundScreen inTab />);
    await fireEvent.press(screen.getByRole('switch', { name: 'Word sound' }));
    expect(screen.getByRole('switch', { name: 'Word sound' })).not.toBeChecked();
    jest.mocked(sayWord).mockClear(); // the first card was said before the switch was turned off
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await next('the bill');
    expect(sayWord).not.toHaveBeenCalled();
    // The next round (or the next app start) reads the saved choice.
    resetWordSound();
    expect(await loadWordSound()).toBe(false);
  });
});

describe('card', () => {
  test('the card back has the round Kai button; it opens the Kai tab about this word', async () => {
    await render(<RoundScreen inTab />);
    await fireEvent.press(screen.getByTestId('review-card'));
    expect(screen.queryByRole('button', { name: 'Make a sentence' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Make a sentence with Kai' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/kai');
    expect(takeKaiStart()).toEqual({ kind: 'word', cardId: 'c1', word: 'tip', translation: 't1', stage: 0 }); // Figma A6: the chip's translation and seed
  });

  test('the first round (full screen, onboarding) has no Kai button: there are no tabs to go to', async () => {
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByTestId('review-card'));
    expect(screen.queryByRole('button', { name: 'Make a sentence with Kai' })).toBeNull();
  });

  test('the stamps are filled with their color and have white text', async () => {
    await render(<RoundScreen inTab />);
    const bg = (id: string) => StyleSheet.flatten(screen.getByTestId(id, hidden).props.style).backgroundColor;
    expect(bg('stamp-hard')).toBe(terra.terracotta);
    expect(bg('stamp-got-it')).toBe(green.forest);
    expect(bg('stamp-too-easy')).toBe(ochre.deep);
  });
});
