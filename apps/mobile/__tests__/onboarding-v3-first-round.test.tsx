import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { ReviewCard } from '@/api/client';
import CommitScreen from '@/app/onboarding/commit';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { SECURE_KEYS } from '@/auth/session-storage';
import { commitAsked, COMMIT_KEY } from '@/onboarding/commitment';
import { startFirstRound, takeTutorial } from '@/review/first-round';
import { getRound, setOpenInTab, setRound } from '@/review/round-store';
import { resetSaves } from '@/review/saver';
import { colors, green } from '@/theme/theme';

// V3 batch 2, the end of onboarding (docs/product.md 7.0 "Onboarding"; Figma O12b, O14, O14b):
// the swipe lesson says "more review" and "less review" on a green coach; the first round ends with the Day 1 streak
// card (flame, the number counts up, "Day 1 done!"), then the commitment (5, 10 or 15 days) on a plain screen, once.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: { tutorial?: string } = {};
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn(), fetchRoundItems: jest.fn(), fetchMemory: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => false), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k), mockClear: () => kept.clear(), mockKept: kept };
});
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const kept = () => (jest.requireMock('@/platform/key-store') as { mockKept: Map<string, string> }).mockKept;
const card = (i: number, word: string): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Eating out', word, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true });
const two = [card(1, 'leave a tip'), card(2, 'the bill')];

beforeEach(async () => {
  jest.clearAllMocks();
  mockParams = {};
  resetSaves();
  takeTutorial();
  setOpenInTab(false);
  (jest.requireMock('@/platform/key-store') as { mockClear(): void }).mockClear();
  mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] });
  mockApi.swipeCard.mockResolvedValue({ id: 'c1', stage: 1, known: false, hard: false, backInDays: 3, again: false });
  mockApi.fetchMemory.mockRejectedValue(new Error('offline'));
  mockApi.fetchRoundItems.mockResolvedValue({ items: two.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards: two });
});

test('the swipe lesson: "Swipe left: more review", "Swipe right: less review", on a green coach', async () => {
  expect(await startFirstRound()).toBe(true);
  await render(<RoundScreen />);
  expect(StyleSheet.flatten(screen.getByTestId('tutorial-panel').props.style).backgroundColor).toBe(green.forest);
  await fireEvent.press(screen.getByTestId('review-card'));
  expect(screen.getByText('Swipe left: more review')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Swipe left' }));
  expect(screen.getByText('Swipe right: less review')).toBeOnTheScreen();
});

test('the first round ends with the Day 1 card; a swipe goes on and opens the commitment once', async () => {
  setRound([two[0]!]);
  const full = await render(<RoundScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/review'), { timeout: 3000 });
  expect(getRound().end?.dayOne).toBe(true);
  await full.unmount();

  const onGoOn = jest.fn();
  await render(<RoundScreen inTab onGoOn={onGoOn} />);
  expect(await screen.findByText('Day 1 done!')).toBeOnTheScreen();
  expect(screen.getByTestId('day-one-card')).toBeOnTheScreen();
  await waitFor(() => expect(screen.getByTestId('day-one-number')).toHaveTextContent('1'));
  expect(screen.getByTestId('day-one-flame')).toBeOnTheScreen();
  expect(screen.getAllByTestId(/^day-one-day-/)).toHaveLength(7);
  expect(screen.getByTestId('day-one-today')).toBeOnTheScreen();
  expect(screen.getByText('Swipe to continue')).toBeOnTheScreen();
  // No long text, no counts of the round (the V2 round card's rows).
  expect(screen.queryByText(/planted your first words/)).toBeNull();
  expect(screen.queryByText(/new words?$/)).toBeNull();

  await fireEvent.press(screen.getByTestId('round-card'));
  await waitFor(() => expect(onGoOn).toHaveBeenCalled());
  expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/commit');
});

// Walkthrough 2026-12-08 (#7), Figma O14 (6062:15633): the Day 1 card has the washi tape strip on its top edge and the
// round confetti over it; no grey bar under the flame.
test('the Day 1 card looks like Figma O14: tape strip, confetti, no bar under the flame', async () => {
  setRound([two[0]!]);
  const full = await render(<RoundScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/review'), { timeout: 3000 });
  await full.unmount();

  await render(<RoundScreen inTab />);
  expect(await screen.findByTestId('day-one-card')).toBeOnTheScreen();
  expect(screen.getByTestId('day-one-tape', { includeHiddenElements: true })).toBeTruthy();
  // Build 12, item 97 (Hamid, 2026-12-09: "the confetti looks frozen"): the still picture is gone; the long falling
  // confetti of a streak plays over the card.
  expect(screen.queryByTestId('day-one-confetti', { includeHiddenElements: true })).toBeNull();
  expect(screen.getByTestId('round-confetti-streak', { includeHiddenElements: true })).toBeTruthy();
  // The only grey (chip) shapes on the card are the week's day dots (round; today's is terracotta): no bar under the flame.
  type Node = { type: string; props: { style?: unknown; testID?: string }; children: (Node | string)[] | null };
  const all = (n: Node | string | null): Node[] => (!n || typeof n === 'string' ? [] : [n, ...(n.children ?? []).flatMap(all)]);
  const card = all(screen.toJSON() as Node).find((n) => n.props.testID === 'day-one-card')!;
  const chips = all(card).map((n) => StyleSheet.flatten(n.props.style as object) ?? {}).filter((st) => (st as { backgroundColor?: string }).backgroundColor === colors.chip);
  expect(chips).toHaveLength(6); // today's dot is terracotta
  for (const st of chips) expect((st as { width?: number }).width).toBe((st as { height?: number }).height);
  await waitFor(() => expect(screen.queryAllByTestId(/^round-confetti/, { includeHiddenElements: true }).length).toBeGreaterThan(0));
});

test('the Day 1 card does not open the commitment when it was asked before', async () => {
  kept().set(COMMIT_KEY, 'none');
  setRound([two[0]!]);
  const full = await render(<RoundScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/review'), { timeout: 3000 });
  await full.unmount();
  const onGoOn = jest.fn();
  await render(<RoundScreen inTab onGoOn={onGoOn} />);
  await fireEvent.press(await screen.findByTestId('round-card'));
  await waitFor(() => expect(onGoOn).toHaveBeenCalled());
  expect(mockRouter.push).not.toHaveBeenCalledWith('/onboarding/commit');
});

test('the commitment: 5, 10 or 15 days on a plain screen; 10 is picked first; the choice is kept on the phone', async () => {
  await render(<CommitScreen />);
  expect(screen.getByText('Keep it going?')).toBeOnTheScreen();
  expect(screen.getByText("Pick a goal. I'll cheer you on every day.")).toBeOnTheScreen();
  expect(screen.getAllByRole('radio')).toHaveLength(3);
  expect(screen.getByRole('radio', { name: '🔥 10 days · Strong' })).toBeChecked();
  expect(screen.getByRole('radio', { name: '🔥 5 days · Good start' })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: '🔥 15 days · Unstoppable' })).toBeOnTheScreen();
  // Plain screen: no progress bar, Undo or speaker.
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  expect(screen.queryByTestId('round-progress')).toBeNull();

  await fireEvent.press(screen.getByRole('radio', { name: '🔥 5 days · Good start' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Commit to 5 days' }));
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  expect(kept().get(COMMIT_KEY)).toBe('5');
  expect(await commitAsked()).toBe(true);
});

test('"Not now" keeps no goal, but it was asked: it does not come again', async () => {
  await render(<CommitScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  expect(kept().get(COMMIT_KEY)).toBe('none');
  expect(await commitAsked()).toBe(true);
});

test('the commitment is forgotten on a fresh install and on Delete account', () => {
  expect(SECURE_KEYS).toContain(COMMIT_KEY);
});
