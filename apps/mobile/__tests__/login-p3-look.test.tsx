import { render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import LoginScreen from '@/app/login';
import { colors, radius } from '@/theme/theme';

// Figma V3 P3 Log in (6062:15934): a green back arrow; "Continue with Apple" is the primary button (green, with its
// 3 pt dark edge), Google and email are secondary buttons (white, the sheet shadow, no line, no marks); the line is
// tertiary ink; the soft square has 32 pt corners. Since log in works (Hamid, 2026-12-14) the "not ready yet" footer is gone.
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
// The icon as a plain view, so its color can be read.
jest.mock('@/components/icon', () => {
  const { View } = jest.requireActual('react-native');
  return { Icon: ({ name, color }: { name: string; color: string }) => <View testID={`icon-${name}`} color={color} /> };
});
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }) }));

const all = { includeHiddenElements: true };
const flat = (s: unknown): ViewStyle & TextStyle => StyleSheet.flatten(s as StyleProp<ViewStyle & TextStyle>) ?? {};

beforeEach(async () => {
  await render(<LoginScreen />);
});

test('the back arrow is green', () => {
  expect(screen.getByTestId('icon-back', all).props.color).toBe(colors.button);
});

test('Apple is the primary button with the dark bottom edge', () => {
  const apple = flat(screen.getByRole('button', { name: 'Continue with Apple' }).props.style);
  expect(apple.backgroundColor).toBe(colors.button);
  expect(apple.borderBottomWidth).toBe(3);
  expect(apple.borderBottomColor).toBe(colors.buttonLift);
});

test('Google and email are secondary buttons: no line, no marks', () => {
  for (const name of ['Continue with Google', 'Continue with email']) {
    const b = flat(screen.getByRole('button', { name }).props.style);
    expect(b.backgroundColor).toBe(colors.surface);
    expect(b.borderWidth ?? 0).toBe(0);
    expect(b.shadowOpacity).toBeGreaterThan(0);
  }
  expect(screen.queryByTestId('login-mark-apple', all)).toBeNull();
  expect(screen.queryByTestId('login-mark-google', all)).toBeNull();
});

test('the line is tertiary ink, the square has 32 pt corners, and no "not ready" footer on the iPhone', () => {
  expect(flat(screen.getByText('So you never lose your progress.').props.style).color).toBe(colors.muted);
  expect(flat(screen.getByTestId('login-kai', all).props.style).borderRadius).toBe(32);
  expect(radius.card).not.toBe(32);
  expect(screen.queryByText('Logging in is not ready yet. It is coming soon.')).toBeNull();
  expect(screen.queryByText('Apple log in is coming soon on this device.')).toBeNull();
});
