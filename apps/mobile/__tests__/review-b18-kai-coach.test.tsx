import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { SECURE_KEYS } from '@/auth/session-storage';
import { play, tap } from '@/feel';
import { takeKaiStart } from '@/kai-tab/start';
import { startFirstRound, takeTutorial } from '@/review/first-round';
import { forgetKaiHint, KAI_HINT_KEY } from '@/review/kai-hint';
import { setOpenInTab, setRound } from '@/review/round-store';
import { resetSaves } from '@/review/saver';
import { colors, green } from '@/theme/theme';

// Build 18 (Hamid, 2026-12-09, item 117; docs/product.md 7.0): the first time the learner sees the round Kai button on
// the back of a card, the green coach names it: "Tap Kai to ask about this word". Once per install. Never in the
// first round's swipe lesson (that round has no Kai button), and it never takes a touch: the card can still be swiped.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
let mockParams: { tutorial?: string } = {};
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn(), fetchRoundItems: jest.fn(), fetchMemory: jest.fn() } }));
jest.mock('@/feel', () => ({ tap: jest.fn(), tapRoll: jest.fn(), play: jest.fn(), prepareSounds: jest.fn(), useFeelSetting: () => [true, jest.fn()] }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('@/review/speak', () => ({ sayWord: jest.fn(), loadVoice: jest.fn(), warmUpSpeech: jest.fn() }));
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k), mockKept: kept };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const kept = () => (jest.requireMock('@/platform/key-store') as { mockKept: Map<string, string> }).mockKept;
const card = (i: number, word: string): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Eating out', word, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: true });
const three = [card(1, 'leave a tip'), card(2, 'the bill'), card(3, 'order')];
const COACH = 'Tap Kai to ask about this word';
const flat = (style: unknown) => StyleSheet.flatten(style as object) as Record<string, unknown>;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const flip = async () => {
  await fireEvent.press(screen.getAllByTestId('review-card').at(-1)!);
  await settle();
};
const kaiButton = () => screen.getByRole('button', { name: 'Make a sentence with Kai' });
const buttonStyle = () => {
  const style = kaiButton().props.style as unknown;
  return flat(typeof style === 'function' ? (style as (s: { pressed: boolean }) => unknown)({ pressed: false }) : style);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  resetSaves();
  takeTutorial();
  takeKaiStart();
  forgetKaiHint();
  kept().clear();
  setOpenInTab(true);
  setRound(three);
  mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] });
  mockApi.swipeCard.mockResolvedValue({ id: 'c1', stage: 2, known: false, hard: false, backInDays: 3, again: false });
  mockApi.fetchMemory.mockRejectedValue(new Error('offline'));
  mockApi.fetchRoundItems.mockResolvedValue({ items: three.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards: three });
});

test('the first back of a card with the Kai button: the green coach says "Tap Kai to ask about this word", with a pop and a soft tap', async () => {
  await render(<RoundScreen inTab />);
  await settle();
  expect(screen.queryByTestId('kai-coach')).toBeNull(); // the front has no Kai button
  await flip();
  const coach = screen.getByTestId('kai-coach');
  expect(screen.getByLabelText(COACH)).toBeOnTheScreen();
  expect(flat(coach.props.style).backgroundColor).toBe(green.forest); // our tutorial style: the green coach
  expect(play).toHaveBeenCalledWith('pop');
  expect(tap).toHaveBeenCalledWith('soft');
  // A green ring around the button the coach talks about (as around Undo in the swipe lesson).
  expect(buttonStyle()).toMatchObject({ borderColor: colors.button, borderWidth: 3 });
});

test('it never takes a touch: the card under it can still be swiped, and the coach leaves with the card', async () => {
  await render(<RoundScreen inTab />);
  await flip();
  expect(screen.getByTestId('kai-coach').props.pointerEvents).toBe('none');
  await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  await waitFor(() => expect(mockApi.swipeCard).toHaveBeenCalledWith('c1', 'got_it'));
  await settle();
  expect(screen.queryByTestId('kai-coach')).toBeNull();
});

test('once per install: the next card has no coach, and the phone keeps that it was shown', async () => {
  await render(<RoundScreen inTab />);
  await flip();
  expect(screen.getByTestId('kai-coach')).toBeOnTheScreen();
  expect(kept().get(KAI_HINT_KEY)).toBe('1');
  expect(SECURE_KEYS).toContain(KAI_HINT_KEY); // a fresh install and Delete account clear it
  await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  await settle();
  await flip();
  expect(kaiButton()).toBeOnTheScreen();
  expect(screen.queryByTestId('kai-coach')).toBeNull();
  expect(buttonStyle().borderWidth).toBe(1.5); // its own thin line, no ring
});

test('shown on an earlier day: no coach', async () => {
  kept().set(KAI_HINT_KEY, '1');
  await render(<RoundScreen inTab />);
  await flip();
  expect(kaiButton()).toBeOnTheScreen();
  expect(screen.queryByTestId('kai-coach')).toBeNull();
});

test('the card turned back to its front: the coach goes', async () => {
  await render(<RoundScreen inTab />);
  await flip();
  expect(screen.getByTestId('kai-coach')).toBeOnTheScreen();
  await flip();
  expect(screen.queryByTestId('kai-coach')).toBeNull();
});

test('a tap on Kai opens the Kai tab with that word', async () => {
  await render(<RoundScreen inTab />);
  await flip();
  await fireEvent.press(kaiButton());
  expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/kai');
  expect(takeKaiStart()).toMatchObject({ kind: 'word', cardId: 'c1', word: 'leave a tip' });
});

test('not in the first round’s swipe lesson: that round has no Kai button and no Kai coach, and the hint is kept for later', async () => {
  setOpenInTab(false);
  expect(await startFirstRound()).toBe(true);
  await render(<RoundScreen />);
  expect(screen.getByTestId('tutorial-panel')).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId('review-card')); // step 1: the card turns to its back
  await settle();
  expect(screen.getByText('Swipe left: more review')).toBeOnTheScreen();
  expect(screen.queryByTestId('kai-coach')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Make a sentence with Kai' })).toBeNull();
  expect(kept().get(KAI_HINT_KEY)).toBeUndefined();
});
