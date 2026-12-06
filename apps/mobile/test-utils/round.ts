import { screen } from '@testing-library/react-native';

// Round 4 (A4): the round shows only its progress bar, no "N words left". Tests read how many items are left from the
// bar's value (what a screen reader reads too).
export function itemsLeft(): number {
  const { max = 0, now = 0 } = screen.getByTestId('round-progress').props.accessibilityValue ?? {};
  return max - now;
}
