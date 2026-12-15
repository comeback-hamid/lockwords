// Coordinator review of #274 against Figma (2026-12-08): Kai at the Figma size on the intro cards, the phone frame
// on intro 1, the big "tip" card on intro 3, and the two Log in frames (O0-L from the welcome screen, P3 from Profile).
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import LoginScreen from '@/app/login';
import CardsScreen from '@/app/onboarding/cards';
import WelcomeBackScreen from '@/app/welcome-back';
import { SwipeDemo } from '@/onboarding/swipe-demo';
import { resetAnswers } from '@/onboarding/store';
import { colors, pure } from '@/theme/theme';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }) }));

const all = { includeHiddenElements: true };
const kai = (id: string) => within(screen.getByTestId(id, all)).getByTestId('kai-canvas', all).props;
const flat = (style: unknown) => [style].flat(4).reduce<Record<string, unknown>>((acc, s) => ({ ...acc, ...(s as object) }), {});
// A Kai box of size S is S × S·20/28; Figma's "Kai / …" instance is the 240 × 260 figure, as tall as the box.
const kaiHeight = (size: number) => Math.round((size * 20) / 28);

beforeEach(() => resetAnswers());

async function openCards() {
  await render(<CardsScreen />); // b20: the intro cards have their own page after the language pages
}

test('Kai is as big as in Figma: 130 pt tall on intros 1 and 2, 120 pt on intro 4 (with the heart)', async () => {
  await openCards();
  expect(kaiHeight(kai('intro-kai-1').width)).toBe(130); // O0b "Kai / New word", 120 × 130
  expect(kaiHeight(kai('intro-kai-2').width)).toBe(130); // O0c "Kai / Idle", 120 × 130
  expect(kaiHeight(kai('intro-kai-4').width)).toBe(120); // O0e "Kai / Mastered", 111 × 120
  expect(kai('intro-kai-4').state).toBe('proud'); // the Mastered mood has the heart
});

test('intro 1: the lock screen sits in a thick dark phone frame, closed at the bottom too', async () => {
  await openCards();
  const phone = flat(screen.getByTestId('lock-screen', all).props.style);
  expect(phone.borderWidth).toBeGreaterThanOrEqual(8);
  expect(phone.borderBottomWidth).not.toBe(0);
});

test('intro 3: the big Figma card: "tip", a filled GOT IT stamp, "Tap to see the meaning"', async () => {
  await render(<SwipeDemo />);
  expect(screen.getByText('tip', all)).toBeTruthy();
  expect(screen.getByText('Tap to see the meaning', all)).toBeTruthy();
  expect(flat(screen.getByTestId('demo-card', all).props.style).width).toBeGreaterThanOrEqual(290);
  expect(flat(screen.getByTestId('demo-stamp-got-it', all).props.style).backgroundColor).toBe(colors.know);
  expect(flat(screen.getByTestId('demo-stamp-hard', all).props.style).backgroundColor).toBe(colors.hard);
});

test('Log in from the welcome screen (Figma O0-L): Welcome back, a big idle Kai, no square, a black Apple button', async () => {
  await render(<WelcomeBackScreen />);
  expect(screen.getByRole('header', { name: 'Welcome back' })).toBeOnTheScreen();
  expect(screen.getByText('Sign in to see your plan.')).toBeOnTheScreen();
  expect(kai('login-kai').state).toBe('idle');
  expect(kaiHeight(kai('login-kai').width)).toBe(160); // "Kai / Idle", 148 × 160
  expect(flat(screen.getByTestId('login-kai', all).props.style).backgroundColor).toBeUndefined();
  expect(flat(screen.getByRole('button', { name: 'Continue with Apple' }).props.style).backgroundColor).toBe(pure.black);
});

test('Log in from Profile (Figma P3): Log in, Kai says hello in the square, a black Apple button', async () => {
  await render(<LoginScreen />);
  expect(screen.getByRole('header', { name: 'Log in' })).toBeOnTheScreen();
  expect(kai('login-kai').state).toBe('greeting');
  expect(kaiHeight(kai('login-kai').width)).toBe(150); // "Kai / Hello", 138 × 150
  expect(flat(screen.getByRole('button', { name: 'Continue with Apple' }).props.style).backgroundColor).toBe(pure.black); // Apple's rule, 2026-12-15 (was green)
});
