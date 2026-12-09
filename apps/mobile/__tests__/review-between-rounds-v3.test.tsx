import { act, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { clearKaiNotice } from '@/review/kai-notice';
import { setOpenInTab, setRound } from '@/review/round-store';
import { streakToShow } from '@/review/streak';
import type { KaiNotice, Round } from '@/review/types';
import { colors, ochre } from '@/theme/theme';

// Figma V3 KM1 and W1 (audit 2026-12-09): the pages between two rounds. KM1: the title on top, Kai speaking in the
// middle, soft green hills at the bottom under "Show message". W1: a butter card with a small lock screen picture, Kai
// saying hello over its top, the title and line centered, a round close button in its corner.
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('@/auth/boot', () => ({
  api: { fetchRoundItems: jest.fn(), fetchReviewHome: jest.fn(), nextRound: jest.fn(), fetchKaiNotice: jest.fn(), closeWidgetCard: jest.fn(), swipeCard: jest.fn(), fetchMemory: jest.fn() },
}));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k) };
});
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const hidden = { includeHiddenElements: true };
const card = { id: 'c1', deckId: 'd1', deckTopic: 'Your job interview', word: 'negotiate', translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: true };
const notice: KaiNotice = { id: 'n1', kind: 'easy', step: 1, part: 'tell', lines: [{ text: 'These words look easy for you.' }], options: [{ key: 'ok', text: 'OK 👍' }] };
const twoRounds: Round = { items: [{ kind: 'card', card }], canLearnMore: false, cards: [card], canContinue: true };

beforeEach(() => {
  jest.clearAllMocks();
  setOpenInTab(false);
  clearKaiNotice();
  jest.mocked(streakToShow).mockResolvedValue({ days: 4, firstToday: false });
  mockApi.fetchRoundItems.mockResolvedValue(twoRounds);
  mockApi.nextRound.mockResolvedValue(twoRounds);
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: false });
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.fetchMemory.mockResolvedValue({ byStage: [], new: 0, learning: 0, mastered: 0, gapsInDays: [] } as never);
});

// The round is over and its card was tapped: the tab shows what comes between this round and the next.
async function betweenRounds() {
  setRound(twoRounds.items);
  await render(<ReviewScreen />);
  await act(async () => void (await new Promise((r) => setTimeout(r, 30))));
  const { setPhase } = jest.requireActual('@/review/round-store') as typeof import('@/review/round-store');
  return setPhase;
}

test('KM1: the title first, then Kai, then the button over soft green hills', async () => {
  mockApi.fetchKaiNotice.mockResolvedValue(notice);
  const setPhase = await betweenRounds();
  await act(async () => setPhase('kai'));
  const page = await screen.findByTestId('kai-message');
  expect(within(page).getByTestId('paper-hills', hidden)).toBeOnTheScreen();
  // Top to bottom: the hills (behind), the title, Kai, the button. `rowOf` is the page child an element sits in.
  const rows = page.children.filter((c): c is Exclude<typeof c, string> => typeof c !== 'string');
  const rowOf = (el: typeof page) => {
    let at: typeof page | null = el;
    while (at && !rows.includes(at)) at = at.parent;
    return at ? rows.indexOf(at) : -1;
  };
  const titleRow = rowOf(within(page).getByRole('header', { name: 'Kai has a message for you' }));
  const buttonRow = rowOf(within(page).getByRole('button', { name: 'Show message' }));
  expect(titleRow).toBeGreaterThan(rowOf(within(page).getByTestId('paper-hills', hidden)));
  expect(buttonRow).toBe(titleRow + 2); // Kai sits between them
});

test('W1: a butter card with the lock screen picture, a centered title and a round close button', async () => {
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: true });
  const setPhase = await betweenRounds();
  await act(async () => setPhase('widget'));
  const widget = await screen.findByTestId('widget-card');
  expect(StyleSheet.flatten(widget.props.style).backgroundColor).toBe(ochre.butter);
  expect(within(widget).getByTestId('widget-phone', hidden)).toBeOnTheScreen();
  expect(within(widget).getByText('negotiate', hidden)).toBeOnTheScreen();
  const title = within(widget).getByText('Put your hard words on your lock screen');
  expect(StyleSheet.flatten(title.props.style).textAlign).toBe('center');
  const close = within(widget).getByTestId('widget-close');
  expect(StyleSheet.flatten(close.props.style)).toMatchObject({ width: 44, height: 44, position: 'absolute' });
  await waitFor(() => expect(within(widget).getByRole('button', { name: 'Set up the widget' })).toBeOnTheScreen());
});

test('W1: the card has the longer Figma line, and a quiet hint under it says the X starts the next round', async () => {
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 0, widgetCardOpen: true });
  const setPhase = await betweenRounds();
  await act(async () => setPhase('widget'));
  const widget = await screen.findByTestId('widget-card');
  expect(within(widget).getByText('Every word you swipe Hard waits there for you. It takes 1 minute.')).toBeOnTheScreen();
  const hint = screen.getByText('Close it to start the next round.');
  expect(within(widget).queryByText('Close it to start the next round.')).toBeNull();
  expect(StyleSheet.flatten(hint.props.style)).toMatchObject({ color: colors.muted, fontSize: 13 });
});
