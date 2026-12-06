import { render, screen, waitFor } from '@testing-library/react-native';

import type { Deck } from '@/api/client';
import DeckScreen from '@/app/deck/[id]';
import { api } from '@/auth/boot';
import { deckPictureParams, pictureFromParams } from '@/decks/picture-params';
import { colors } from '@/theme/theme';

// Round 5, part E (Figma D3): the deck page shows the deck's picture on top, in the same frame as the Decks list.
let mockParams: Record<string, string> = { id: 'd1' };
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => mockParams }));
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

test('a deck with a picture: the picture on top, in the round frame', async () => {
  mockParams = { id: 'd1', picture: 'https://x/p.png' };
  await shown();
  const frame = screen.getByTestId('deck-picture-frame');
  expect(flat(frame.props.style).borderColor).toBe(colors.line);
  expect(flat(frame.props.style).width).toBe(100);
});

test('a deck opened with no picture: no frame', async () => {
  mockParams = { id: 'd1' };
  await shown();
  expect(screen.queryByTestId('deck-picture-frame')).toBeNull();
});
