import { render, screen } from '@testing-library/react-native';
import { Dimensions, I18nManager, StyleSheet, Text, type TextStyle, type ViewStyle } from 'react-native';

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
  // No percents at all: `50%` is measured before the tip shrinks to its text (found on the simulator, steps 1 and 4).
  const inStrip = flat((screen.getByTestId('tutorial-tip-pointer').children[0] as unknown as { props: { style: unknown } }).props.style);
  for (const box of [pointer, inStrip]) for (const v of [box.top, box.bottom, box.left, box.right]) expect(typeof v).not.toBe('string');
  expect([pointer.alignItems, pointer.justifyContent]).toContain('center');
});

const undoPlace = () => {
  let place = screen.getByTestId('tutorial-tip').parent;
  while (place && flat(place.props.style).position !== 'absolute') place = place.parent;
  return place!;
};

test('step 5: the tip stands in the row of Undo, beside the rings: not over the clock, not over the card', async () => {
  await draw(5);
  const box = flat(undoPlace().props.style);
  expect(n(box.top) + n(box.height) / 2).toBe(-roundFrame.cardTop - roundFrame.controls / 2); // the layer starts at the card's top edge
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

// A phone drops the lines of a text that do not fit in a row of a fixed height: "Swipe left" showed without "if it's hard".
test.each([2, 3, 5] as TutorialStep[])('step %i: the row of the tip has room for the whole tip', async (step) => {
  await draw(step);
  const inside = flat(screen.getByTestId('tutorial-tip-inside').props.style);
  const lines = step === 5 ? 1 : 3; // a long language may need a third line
  expect(n(flat(undoPlace().props.style).height)).toBeGreaterThanOrEqual(lines * tutorial.tipLine + 2 * n(inside.paddingVertical));
});

// On a mirrored phone the tip is to the left of Undo, so its triangle points right.
test.each([[false, 'left'], [true, 'right']] as const)('step 5, mirrored phone %s: the triangle points %s, at Undo', async (mirrored, side) => {
  const before = I18nManager.isRTL;
  I18nManager.isRTL = mirrored;
  try {
    await draw(5);
    expect(flat(screen.getByTestId(`tutorial-tip-triangle-${side}`).props.style).direction).toBe('ltr');
  } finally {
    I18nManager.isRTL = before;
  }
});

// iPhone SE: the picture is lower than the arrow and the tip together, and the tip covered the word.
test.each([[667, -tutorial.arrow / 2], [852, 0]])('step 4 in a window %i high: the arrow starts at %i', async (height, top) => {
  const window = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height, scale: 2, fontScale: 1 });
  try {
    await draw(4);
    expect(flat(undoPlace().props.style).top).toBe(top);
  } finally {
    window.mockRestore();
  }
});
