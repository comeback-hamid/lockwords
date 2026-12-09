import { render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { PlanSteps } from '@/components/chat/plan-steps';
import { colors, green, type } from '@/theme/theme';

// Figma V3 O10e "making your plan card" (6062:10714): done = green disc with a check, now = a ring with a dot,
// later = an empty ring; 14 pt labels; an 8 pt bar in leaf green.
const flat = (s: unknown): ViewStyle & TextStyle => StyleSheet.flatten(s as StyleProp<ViewStyle & TextStyle>) ?? {};
const all = { includeHiddenElements: true };

beforeEach(async () => {
  await render(<PlanSteps steps={[{ key: 'pick', done: true }, { key: 'tailor', done: false }, { key: 'check', done: false }]} />);
});

test('the three marks', () => {
  expect(flat(screen.getByTestId('plan-mark-done', all).props.style).backgroundColor).toBe(colors.button);
  const now = flat(screen.getByTestId('plan-mark-now', all).props.style);
  expect(now.borderWidth).toBe(1.5);
  expect(now.borderColor).toBe(colors.button);
  expect(screen.getByTestId('plan-mark-now-dot', all)).toBeTruthy();
  const later = flat(screen.getByTestId('plan-mark-later', all).props.style);
  expect(later.borderWidth).toBe(1.5);
  expect(later.borderColor).toBe(colors.line);
  expect(later.backgroundColor ?? 'transparent').toBe('transparent');
});

test('the labels are 14 pt; the step now is medium', () => {
  expect(flat(screen.getByText('Picked the best plan for your level and goal', all).props.style).fontSize).toBe(14);
  expect(flat(screen.getByText('Added words for you', all).props.style).fontFamily).toBe(type.smallStrong.fontFamily);
});

test('the bar is 8 pt with a leaf green fill', () => {
  const fill = flat(screen.getByTestId('plan-steps-bar', all).props.style);
  expect(fill.height).toBe(8);
  expect(fill.backgroundColor).toBe(green.leaf);
});
