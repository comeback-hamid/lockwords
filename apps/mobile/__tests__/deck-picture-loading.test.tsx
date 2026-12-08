import { act, render, screen } from '@testing-library/react-native';

import { DeckPicture } from '@/decks/plan-view';

// Batch 0 (Hamid's iPhone, 2026-12-08): on Decks a deck's picture could stay an empty frame for ever ("loading") when
// it was slow or could not be loaded. Now the deck icon waits in the frame until the picture is there, and stays when
// the picture cannot be loaded.
const deck = { kind: 'plan' as const, pictureUrl: 'https://x.test/deck.webp' };

test('while the picture loads, the deck icon is in the frame', async () => {
  await render(<DeckPicture deck={deck} />);
  expect(screen.getByTestId('deck-picture-loading')).toBeTruthy();
  await act(async () => screen.getByTestId('deck-picture').props.onLoad({ nativeEvent: {} }));
  expect(screen.queryByTestId('deck-picture-loading')).toBeNull();
});

test('a picture that cannot be loaded: the deck icon, never an empty frame', async () => {
  await render(<DeckPicture deck={deck} />);
  await act(async () => screen.getByTestId('deck-picture').props.onError({ nativeEvent: { error: 'down' } }));
  expect(screen.queryByTestId('deck-picture')).toBeNull();
  expect(screen.getByTestId('deck-picture-empty')).toBeTruthy();
});

// docs/v2/behavior.md, Decks: "pictures of the decks on screen are loaded ahead".
test('the Decks tab loads every deck picture of the plan ahead, once the plan is there', () => {
  const { picturesOf } = jest.requireActual<typeof import('@/decks/plan-view')>('@/decks/plan-view');
  const decks = [
    { kind: 'random', pictureUrl: 'https://x.test/r.webp' },
    { kind: 'plan', pictureUrl: 'https://x.test/a.webp' },
    { kind: 'plan' },
    { kind: 'plan', pictureUrl: 'https://x.test/a.webp' },
  ] as const;
  expect(picturesOf(decks as never)).toEqual(['https://x.test/a.webp']);
});
