import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { WordAdd } from '@/kai-tab/word-add';
import { colors, space, type } from '@/theme/theme';

// Figma audit 2026-12-09, K3 "added word card" (6062:14778): a 24-point seed beside the word (17 semibold), the meaning
// in 14 regular secondary ink, and "✓ Added to My words…" in 13 medium forest green, 8 points apart.
const WORD = { word: 'negotiate', translation: 'to talk to reach an agreement', example: '', exampleTranslation: '', addTo: 'Random words', addToLabel: 'Random words · December', added: true, already: false };
const flat = (el: { props: Record<string, unknown> }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

test('the added card has the sizes of Figma K3', async () => {
  await render(<WordAdd word={WORD} onAdd={async () => 'added'} />);
  expect(flat(screen.getByText('negotiate')).fontSize).toBe(type.headlineSmall.fontSize);
  const meaning = flat(screen.getByText('to talk to reach an agreement'));
  expect(meaning.fontSize).toBe(type.small.fontSize);
  expect(meaning.color).toBe(colors.text2);
  const added = flat(screen.getByText('Added to My words. You will see it in your next round.'));
  expect(added.fontSize).toBe(type.caption.fontSize);
  expect(added.color).toBe(colors.button);
  // Build 12, item 87: the seed stands on a cream circle; the circle has the Figma size.
  // b20 (Lockwords 2.2): the circle is part of the plant's art, so the plant itself has the Figma size (it replaces
  // the check of a separate circle View).
  expect(flat(screen.getByTestId('added-word-seed'))).toMatchObject({ width: space[24] });
  expect(screen.getByTestId('added-word-seed-still-seed')).toBeTruthy();
});
