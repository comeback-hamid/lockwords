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
  // V3 (Figma O0a "I already have an account", O4, O7c): the link is green Paper/Small strong text with no underline at all.
  it('TextLink is green text with no underline (Figma V3), never the font underline', async () => {
    await render(<TextLink label="I already have an account" onPress={() => {}} />);
    const text = flatText(screen.getByText('I already have an account').props.style);
    expect(text.textDecorationLine).toBeUndefined();
    expect(text.color).toBe(colors.button);
    expect(text.fontSize).toBe(14);
    expect(screen.queryByTestId('link-line')).toBeNull();
  });

  it('"Try again" draws a thin line of its own too', async () => {
    await render(<LoadError message="Could not load" onRetry={() => {}} />);
    expect(flatText(screen.getByText('Try again').props.style).textDecorationLine).toBeUndefined();
    expect(flatView(screen.getByTestId('link-line').props.style).borderBottomColor).toBe(colors.greenText);
  });
});
