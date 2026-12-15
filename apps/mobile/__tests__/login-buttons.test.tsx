import { act, render, screen } from '@testing-library/react-native';
import { processColor, StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import LoginScreen from '@/app/login';
import WelcomeBackScreen from '@/app/welcome-back';
import { setLanguage } from '@/i18n';
import fa from '@/i18n/locales/fa.json';
import { colors, pure } from '@/theme/theme';

// The three ways in on both log in pages, Figma P3 (6062:15934) and O0-L (6062:5666). Changed 2026-12-15 (Hamid, from
// his iPhone: no logos, words too high). The Apple and Google buttons follow the makers' own rules:
// developer.apple.com/design/human-interface-guidelines/sign-in-with-apple and
// developers.google.com/identity/branding-guidelines.
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
// The icon as a plain view, so its color can be read.
jest.mock('@/components/icon', () => {
  const { View } = jest.requireActual('react-native');
  return { Icon: ({ name, color }: { name: string; color: string }) => <View testID={`icon-${name}`} color={color} /> };
});
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }) }));

const all = { includeHiddenElements: true };
const flat = (s: unknown): ViewStyle & TextStyle => StyleSheet.flatten(s as StyleProp<ViewStyle & TextStyle>) ?? {};

afterEach(async () => {
  await act(async () => setLanguage('en'));
});

describe.each([['P3, from Profile', LoginScreen], ['O0-L, Welcome back', WelcomeBackScreen]])('the three buttons: %s', (_, Page) => {
  beforeEach(async () => {
    await render(<Page />);
  });
  const button = (name: string) => flat(screen.getByRole('button', { name }).props.style);

  // Apple: "The overall color needs to remain black or white"; no own colors for the logo and the words.
  test('Apple is black with a white logo and white words, no green', () => {
    const apple = button('Continue with Apple');
    expect(apple.backgroundColor).toBe(pure.black);
    expect(apple.borderBottomWidth ?? 0).toBe(0);
    expect(flat(screen.getByText('Continue with Apple').props.style).color).toBe(pure.white);
    expect(screen.getByTestId('login-mark-apple', all).props.tintColor).toBe(processColor(pure.white));
  });

  // Google's light button: white, a 1 px #747775 line, #1F1F1F words, the G in its own four colors.
  test('Google is its light button, and its G keeps its own colors', () => {
    const google = button('Continue with Google');
    expect(google.backgroundColor).toBe('#ffffff');
    expect(google.borderWidth).toBe(1);
    expect(google.borderColor).toBe('#747775');
    expect(flat(screen.getByText('Continue with Google').props.style).color).toBe('#1f1f1f');
    expect(screen.getByTestId('login-mark-google', all).props.tintColor).toBeUndefined();
  });

  test('email is our secondary button with a mail icon', () => {
    expect(button('Continue with email').backgroundColor).toBe(colors.surface);
    expect(screen.getByTestId('icon-mail', all).props.color).toBe(colors.text);
  });

  test('no button is bigger than Apple', () => {
    for (const name of ['Continue with Google', 'Continue with email']) expect(button(name).height).toBe(button('Continue with Apple').height);
  });

  test('in a right-to-left app the logo stands before the words, on the right', async () => {
    expect(button('Continue with Apple').flexDirection).toBe('row');
    await act(async () => setLanguage('fa'));
    const name = fa['login.apple'];
    expect(button(name).flexDirection).toBe('row-reverse');
  });
});
