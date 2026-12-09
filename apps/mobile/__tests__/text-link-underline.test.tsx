import { render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { TextLink } from '@/components/button';
import { LoadError } from '@/components/load-state';
import { colors } from '@/theme/theme';

// iOS drew Mona Sans's own underline as a thick, broken bar ("I already have an account", walkthrough 2026-12-08).
// A link's underline is a thin line of its own under the text, as on the round's deck link.
const flatText = (s: unknown): TextStyle => StyleSheet.flatten(s as StyleProp<TextStyle>) ?? {};
const flatView = (s: unknown): ViewStyle => StyleSheet.flatten(s as StyleProp<ViewStyle>) ?? {};

describe('link underlines', () => {
  it('TextLink draws a thin line of its own, not the font underline', async () => {
    await render(<TextLink label="I already have an account" onPress={() => {}} />);
    expect(flatText(screen.getByText('I already have an account').props.style).textDecorationLine).toBeUndefined();
    const line = flatView(screen.getByTestId('link-line').props.style);
    expect(line.borderBottomWidth).toBe(1);
    expect(line.borderBottomColor).toBe(colors.muted);
  });

  it('"Try again" draws a thin line of its own too', async () => {
    await render(<LoadError message="Could not load" onRetry={() => {}} />);
    expect(flatText(screen.getByText('Try again').props.style).textDecorationLine).toBeUndefined();
    expect(flatView(screen.getByTestId('link-line').props.style).borderBottomColor).toBe(colors.greenText);
  });
});
