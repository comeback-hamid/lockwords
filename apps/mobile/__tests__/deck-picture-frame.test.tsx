import { render, screen, waitFor } from '@testing-library/react-native';

import type { Deck } from '@/api/client';
import DeckScreen from '@/app/deck/[id]';
import { api } from '@/auth/boot';
import { deckPictureParams, pictureFromParams } from '@/decks/picture-params';
import { colors } from '@/theme/theme';

// Round 5, part E (Figma D3): the deck page shows the deck's picture on top, in the same frame as the Decks list.
let mockParams: Record<string, string> = { id: 'd1' };
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => mockParams }));
// The icon as a plain view that keeps its name and color, so the test can read them.
jest.mock('@/components/icon', () => {
  const { View } = jest.requireActual('react-native');
  return { Icon: ({ name, color }: { name: string; color: string }) => <View testID={`icon-${name}`} color={color} /> };
});
jest.mock('@/auth/boot', () => ({ api: { fetchDeck: jest.fn(), removeCard: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const deck: Deck = { id: 'd1', topic: 'job interview', title: 'Your job interview', titleTranslation: null, reason: 'r', cefr: 'B1', kind: 'topic', wordCount: 0, status: 'ready', state: 'ready', cards: [] };
const flat = (style: unknown) => [style].flat(3).reduce<Record<string, unknown>>((all, s) => ({ ...all, ...(s as object) }), {});
const shown = async () => {
  mockApi.fetchDeck.mockResolvedValue(deck);
  await render(<DeckScreen />);
  await waitFor(() => expect(screen.getByRole('header', { name: 'Your job interview' })).toBeOnTheScreen());
};

test('the Decks tab hands over the picture: only what is there', () => {
  expect(deckPictureParams({ kind: 'plan', pictureUrl: 'https://x/p.png' })).toEqual({ picture: 'https://x/p.png' });
  expect(deckPictureParams({ kind: 'random' })).toEqual({ kind: 'random' });
  expect(deckPictureParams({ kind: 'plan' })).toEqual({});
  expect(pictureFromParams({})).toBeNull();
  expect(pictureFromParams({ kind: 'random' })).toEqual({ kind: 'random' });
});

test('a deck with a picture: the picture in the round frame, 72 pt, on the right of the title (Figma V3 D3)', async () => {
  mockParams = { id: 'd1', picture: 'https://x/p.png' };
  await shown();
  const frame = screen.getByTestId('deck-picture-frame');
  expect(flat(frame.props.style).borderColor).toBe(colors.line);
  expect(flat(frame.props.style).width).toBe(72);
  // One row: the title (and its meta line) first, the picture after it.
  const head = screen.getByTestId('deck-head');
  expect(flat(head.props.style).flexDirection).toBe('row');
  const kids = head.props.children.flat().filter(Boolean);
  expect(kids[kids.length - 1].props.deck).toBeTruthy();
});

test('the back chevron is green (Figma V3 D3)', async () => {
  mockParams = { id: 'd1' };
  await shown();
  expect(screen.getByTestId('icon-back').props.color).toBe(colors.greenText);
});

test('a deck opened with no picture: no frame', async () => {
  mockParams = { id: 'd1' };
  await shown();
  expect(screen.queryByTestId('deck-picture-frame')).toBeNull();
});
