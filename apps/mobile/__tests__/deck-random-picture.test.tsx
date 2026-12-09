import { render, screen } from '@testing-library/react-native';

import { DeckPicture } from '@/decks/plan-view';
import { colors } from '@/theme/theme';

// Figma V3 D1 (6014:4) and D1c: the "Random words" deck has a plain pale green square, no picture.
// The V2 jar drawing (assets/decks/random-words.png) is gone.
const flat = (style: unknown) => [style].flat(3).reduce<Record<string, unknown>>((all, s) => ({ ...all, ...(s as object) }), {});

test.each([true, false])('Random words is a plain mint square (in a row: %s)', async (inRow) => {
  await render(<DeckPicture deck={{ kind: 'random' }} inRow={inRow} />);
  const square = screen.getByTestId('deck-picture-random');
  expect(flat(square.props.style).backgroundColor).toBe(colors.greenBg);
  expect(square.props.source).toBeUndefined();
  expect(screen.queryByTestId('deck-picture')).toBeNull();
});
