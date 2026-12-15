import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ButtonPrimary } from '@/components/button';
import { type } from '@/theme/theme';

// Hamid, 2026-12-15 (his iPhone, the log in page in Persian): the words of a button sat above its middle.
// Vazirmatn's letters need a line of 1.5625 x the font size (ascent 1.025, descent 0.537 in the font file). In a
// shorter line the phone keeps the bottom and takes the rest off the top, so the words move up: about 4 pt at 17/22.
const VAZIRMATN_LINE = 1.025390625 + 0.537109375;

test.each(['ادامه', 'Continue'])('the line of a button is never shorter than its font needs: %s', async (label) => {
  await render(<ButtonPrimary label={label} onPress={() => {}} />);
  const { lineHeight, fontSize } = StyleSheet.flatten(screen.getByText(label).props.style);
  if (lineHeight !== undefined) expect(lineHeight).toBeGreaterThanOrEqual(fontSize * VAZIRMATN_LINE);
  expect(fontSize).toBe(type.button.fontSize);
});
