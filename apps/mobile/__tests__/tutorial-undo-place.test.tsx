import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

import { roundFrame } from '@/review/frame';
import { TutorialLayer, UndoWaves, type TutorialStep } from '@/review/tutorial';
import { layout, tutorial } from '@/theme/theme';

// Hamid's iPhone, 2026-12-15, "Tap to go back": the tip's own triangle cut the "T", the tip covered the card's label,
// and the rings ran off the left edge and over the practice clock.
type Box = ViewStyle & TextStyle;
const flat = (s: unknown) => (StyleSheet.flatten(s as ViewStyle) ?? {}) as Box;
const n = (v: unknown) => v as number;
const draw = (step: TutorialStep) => render(<TutorialLayer step={step} onMove={() => {}} />);

// React Native measures the percent insets of a floating box against its parent's room inside the padding (a kept old
// Yoga rule), a browser against the whole box. So the tip's box has no padding, and the triangle is placed in points.
test.each([1, 2, 3, 4, 5] as TutorialStep[])('step %i: the triangle sits outside the tip, never over its text', async (step) => {
  await draw(step);
  const tip = flat(screen.getByTestId('tutorial-tip').props.style);
  for (const key of ['padding', 'paddingHorizontal', 'paddingVertical', 'paddingLeft', 'paddingTop'] as const) expect(tip[key]).toBeUndefined();
  const pointer = flat(screen.getByTestId('tutorial-tip-pointer').props.style);
  const outside = [pointer.top, pointer.bottom, pointer.left, pointer.right].filter((v) => v === -tutorial.pointer);
  expect(outside).toHaveLength(1);
  expect([pointer.top, pointer.bottom, pointer.left, pointer.right]).not.toContain('100%');
});

const undoPlace = () => {
  let place = screen.getByTestId('tutorial-tip').parent;
  while (place && flat(place.props.style).position !== 'absolute') place = place.parent;
  return place!;
};

test('step 5: the tip stands in the row of Undo, beside the rings: not over the clock, not over the card', async () => {
  await draw(5);
  const box = flat(undoPlace().props.style);
  expect(n(box.top) + n(box.height)).toBe(-roundFrame.cardTop); // the layer starts at the card's top edge
  expect(box.height).toBe(roundFrame.controls);
  // One line of the tip is taller than the row, but stays in the free room above and under it.
  const inside = flat(screen.getByTestId('tutorial-tip-inside').props.style);
  const over = (tutorial.tipLine + 2 * n(inside.paddingVertical) - roundFrame.controls) / 2;
  expect(over).toBeLessThanOrEqual(Math.min(roundFrame.rowGap, roundFrame.cardTop));
  expect(n(box.left) - tutorial.pointer).toBeGreaterThanOrEqual(12 + (tutorial.wave * tutorial.waveMost) / 2); // 12 = Undo's middle
});

test('step 5 follows the phone: its layer is not held left to right, so on a mirrored phone the tip is beside Undo too', async () => {
  const view = await draw(5);
  expect(flat(screen.getByTestId('tutorial-layer').props.style).direction).toBeUndefined();
  expect(flat(undoPlace().props.style).direction).toBeUndefined();
  await view.unmount();
  await draw(2);
  expect(flat(screen.getByTestId('tutorial-layer').props.style).direction).toBe('ltr'); // a swipe's left stays left
});

test('the rings around Undo stay on the screen and under the practice clock', async () => {
  await render(
    <UndoWaves>
      <Text>undo</Text>
    </UndoWaves>,
  );
  const radius = (tutorial.wave * tutorial.waveMost) / 2;
  expect(radius).toBeLessThanOrEqual(layout.sideMargin + 12);
  expect(radius).toBeLessThanOrEqual(roundFrame.controls / 2 + roundFrame.rowGap);
});
