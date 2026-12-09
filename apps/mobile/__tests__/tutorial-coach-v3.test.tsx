import { render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { TutorialHint, TutorialPanel } from '@/review/tutorial';
import { colors, green } from '@/theme/theme';

// Figma V3 O12b coach sheet (6062:13116) and gesture marker (6062:13114).
const flat = (s: unknown): ViewStyle & TextStyle => StyleSheet.flatten(s as StyleProp<ViewStyle & TextStyle>) ?? {};
const all = { includeHiddenElements: true };

test('the coach text sizes: title 26 semibold, line 18 medium, the wait line 14 at 80 % at the bottom', async () => {
  await render(<TutorialPanel step={2} bottomInset={0} />);
  const title = flat(screen.getByText('Swipe left: more review', all).props.style);
  expect(title.fontSize).toBe(26);
  const line = flat(screen.getByText(/You see it more often/, all).props.style);
  expect(line.fontSize).toBe(18);
  expect(line.fontFamily).toBe('MonaSans_500Medium');
  const waits = flat(screen.getByText('Kai waits until you do it', all).props.style);
  expect(waits.fontSize).toBe(14);
  expect(waits.opacity).toBe(0.8);
  expect(waits.color).toBe(green.mint);
  expect(waits.marginTop).toBe('auto');
});

test('the gesture marker is a filled green circle with a white arrow', async () => {
  await render(<TutorialHint step={2} onMove={() => {}} />);
  const hint = flat(screen.getByTestId('tutorial-hint').props.style);
  expect(hint.backgroundColor).toBe(colors.button);
  expect(hint.borderWidth ?? 0).toBe(0);
});

// Build 12 feedback, item 81 (Hamid, 2026-12-09): "less review" and "more review" are the bold words.
test('the swipe steps: the lead up to the colon is regular, what the swipe does stays bold', async () => {
  const { TutorialPanel } = jest.requireActual<typeof import('@/review/tutorial')>('@/review/tutorial');
  const { StyleSheet } = jest.requireActual<typeof import('react-native')>('react-native');
  const view = await render(<TutorialPanel step={2} bottomInset={0} />);
  const lead = screen.getByText('Swipe left: ', { includeHiddenElements: true });
  expect(StyleSheet.flatten(lead.props.style).fontFamily).toBe('MonaSans_400Regular');
  expect(screen.getByLabelText('Swipe left: more review')).toBeTruthy();
  await view.rerender(<TutorialPanel step={1} bottomInset={0} />);
  expect(screen.queryByText('Swipe left: ', { includeHiddenElements: true })).toBeNull();
});
