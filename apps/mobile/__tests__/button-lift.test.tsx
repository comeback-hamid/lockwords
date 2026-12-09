import { render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { ButtonPrimary } from '@/components/button';
import { colors, layout } from '@/theme/theme';

// Figma V3 Paper/Button: a 54 pt green face with a hard 3 pt darker edge under it (drop shadow 0, 3, no blur, #24512A,
// the same in light and dark).
test('the primary button has its 3 pt dark green edge at the bottom', async () => {
  await render(<ButtonPrimary label="Let’s start" onPress={() => {}} testID="b" />);
  const style = StyleSheet.flatten(screen.getByTestId('b').props.style as StyleProp<ViewStyle>) ?? {};
  expect(style.borderBottomWidth).toBe(3);
  expect(style.borderBottomColor).toBe(colors.buttonLift);
  expect(colors.buttonLift).toBe('#24512a');
  expect(style.height).toBe(layout.buttonHeight);
});
