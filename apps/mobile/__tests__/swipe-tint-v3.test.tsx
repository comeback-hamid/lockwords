import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import Animated, { makeMutable } from 'react-native-reanimated';

import { NO_PULL, SIDE, SwipeTint, TOP_BAND, useHintColor, type Pull } from '@/review/swipe-tint';
import { colors, green, terra } from '@/theme/theme';

// Figma V3 R3, R4, R5 (audit 2026-12-09): while a word card is dragged, the side it goes to lights up (Hard: the left
// third, pale terra; Got it: the right third, pale green; Too easy: a butter band at the top), and the other two
// hints under the card turn gray.
const hidden = { includeHiddenElements: true };
const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id, hidden).props.style);

test('the tint: nothing at rest; the side of the pull lights up', async () => {
  const { unmount } = await render(<SwipeTint pull={makeMutable<Pull>(NO_PULL)} />);
  expect(style('tint-hard')).toMatchObject({ left: 0, width: SIDE, backgroundColor: colors.hardTint, opacity: 0 });
  expect(style('tint-got-it')).toMatchObject({ right: 0, width: SIDE, backgroundColor: colors.knowTint, opacity: 0 });
  expect(style('tint-too-easy')).toMatchObject({ top: 0, height: TOP_BAND, backgroundColor: colors.tooEasyTint, opacity: 0 });
  await unmount();
  await render(<SwipeTint pull={makeMutable<Pull>({ gotIt: 0, hard: 1, tooEasy: 0 })} />);
  expect(style('tint-hard').opacity).toBe(1);
  expect(style('tint-got-it').opacity).toBe(0);
});

function Hint({ pull, answer, color }: { pull: ReturnType<typeof makeMutable<Pull>>; answer: keyof Pull; color: string }) {
  const c = useHintColor(pull, answer, color);
  return <Animated.Text testID={`hint-${answer}`} style={c}>{answer}</Animated.Text>;
}

const rgba = (hex: string) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, 1)`;

test('the hints: their own colors at rest; pulled toward Hard, Got it turns gray and Hard keeps its color', async () => {
  const hints = (pull: Pull) => {
    const p = makeMutable<Pull>(pull);
    return (
      <Text>
        <Hint pull={p} answer="hard" color={terra.deep} />
        <Hint pull={p} answer="gotIt" color={green.forest} />
      </Text>
    );
  };
  const { unmount } = await render(hints(NO_PULL));
  expect(style('hint-gotIt').color).toBe(rgba(green.forest));
  await unmount();
  await render(hints({ gotIt: 0, hard: 1, tooEasy: 0 }));
  expect(style('hint-gotIt').color).toBe(rgba(colors.muted));
  expect(style('hint-hard').color).toBe(rgba(terra.deep));
});

// Figma V3 PR3: the SKIP stamp on a quick check is an outline stamp (paper inside, a dark line and dark text, tilted).
test('the SKIP stamp is an outline stamp', async () => {
  const { Stamp } = jest.requireActual('@/review/flashcard') as typeof import('@/review/flashcard');
  await render(<Stamp testID="stamp-skip" style={{}} title="SKIP" note="NOTHING CHANGES" color={colors.text2} tilt="8deg" outline />);
  expect(style('stamp-skip')).toMatchObject({ borderWidth: 3, borderColor: colors.text2, backgroundColor: colors.surface, transform: [{ rotate: '8deg' }] });
  expect(StyleSheet.flatten(screen.getByText('SKIP').props.style).color).toBe(colors.text2);
});
