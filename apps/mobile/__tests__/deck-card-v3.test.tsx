import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { Deck } from '@/api/client';
import DeckScreen from '@/app/deck/[id]';
import { api } from '@/auth/boot';
import { roundFrame } from '@/review/frame';

// V3 batch 4 (Figma D3b; #219 made the review top bar): a word's card on the deck page has the same room above it as
// a card in a round (the V3 top bar), so the two cards are the same size. No deck chip on the card (V3 review card).
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => ({ id: 'd1' }) }));
jest.mock('@/auth/boot', () => ({ api: { fetchDeck: jest.fn(), removeCard: jest.fn() } }));
jest.mock('@/review/speak', () => ({ sayWord: jest.fn(), loadVoice: jest.fn(() => () => {}), warmUpSpeech: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const deck: Deck = {
  id: 'd1', topic: 'job interview', title: 'Your job interview', titleTranslation: null, reason: 'r', cefr: 'B1', kind: 'topic', wordCount: 1, status: 'ready', state: 'ready',
  cards: [{ id: 'c0', position: 0, word: 'follow up', translation: 'hacer seguimiento', example: 'I will follow up.', exampleTranslation: 'Voy a hacer seguimiento.', stage: 4, cardReady: true }],
};

test('the card has the round top bar above it and no deck chip', async () => {
  jest.mocked(api).fetchDeck.mockResolvedValue(deck);
  await render(<DeckScreen />);
  await waitFor(() => expect(screen.getByRole('header', { name: 'Your job interview' })).toBeOnTheScreen());
  await fireEvent.press(screen.getByLabelText(/^follow up/));
  const flat = (id: string) => Object.assign({}, ...[screen.getByTestId(id).props.style].flat(3)) as Record<string, unknown>;
  expect(flat('card-popup-top').height).toBe(roundFrame.topBar);
  expect(screen.getAllByText('Your job interview')).toHaveLength(1); // the page's title only
});
