import { fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import CardsScreen from '@/app/onboarding/cards';
import IntroScreen from '@/app/onboarding/intro';
import { resetAnswers, setAnswers } from '@/onboarding/store';

// V3 batch 2 (Hamid, 2026-12-08; docs/product.md 7.0 "Onboarding"; Figma V3 O0a to O0e):
// - The welcome screen comes first: Kai, "Hello, I’m Kai", Let’s start, and "I already have an account" (opens login).
// - Then 4 intro cards with dots. Card 4 is new: "Words grow like plants" (spaced review). The V2 hello card is gone.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
const mockSaveProfile = jest.fn();
jest.mock('@/auth/boot', () => ({ api: { saveProfile: (p: unknown) => mockSaveProfile(p) } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const button = (name: string) => screen.getByRole('button', { name });
const all = { includeHiddenElements: true };

beforeEach(() => {
  jest.clearAllMocks();
  resetAnswers();
});

test('the welcome screen: Kai says hello, with Let’s start and a way in for an account; no dots', async () => {
  await render(<IntroScreen />);
  expect(screen.getByRole('header', { name: 'Hello, I’m Kai' })).toBeOnTheScreen();
  expect(screen.getByTestId('welcome-kai')).toBeOnTheScreen();
  expect(screen.queryByTestId('intro-dot-on')).toBeNull();
  await fireEvent.press(button('I already have an account'));
  expect(mockRouter.push).toHaveBeenCalledWith('/welcome-back'); // Log in as Figma O0-L
});

test('a short screen (iPhone SE, the iPad window): the hills are lower, so nothing covers the logo or the greeting', async () => {
  const hills = () => StyleSheet.flatten(screen.getByTestId('welcome-hills', all).props.style).height as number;
  const size = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 402, height: 874, scale: 3, fontScale: 1 });
  await render(<IntroScreen />);
  const tall = hills();
  await screen.unmount();
  size.mockReturnValue({ width: 375, height: 667, scale: 2, fontScale: 1 });
  await render(<IntroScreen />);
  expect(hills()).toBeLessThan(tall * 0.7);
  await screen.unmount();
  await render(<CardsScreen />);
  expect(screen.queryByText('Lockwords', all)).toBeNull(); // the first card leaves the name out, so its text is not cut
  size.mockRestore();
});

test('the 4 intro cards (b20: their own page); card 4 is Words grow like plants, with every plant stage', async () => {
  await render(<CardsScreen />); // b20: the intro cards have their own page after the language pages
  expect(screen.queryByRole('header', { name: 'Hello, I’m Kai' })).toBeNull();
  for (const title of ['Your words,\non your lock screen.', 'Decks made\nfor you.', 'Review by swiping.', 'Words grow\nlike plants.']) expect(screen.getByText(title, all)).toBeTruthy();
  expect(screen.getByText('Spaced repetition: you review each word on a schedule, so it sticks.', all)).toBeTruthy();
  expect(screen.getAllByTestId('intro-plant-time', all)).toHaveLength(6); // b20-grow-intro: the six stages are the design's art, each with its label
  expect(screen.getByLabelText('Page 1 of 4')).toBeOnTheScreen();
  for (const page of [2, 3, 4]) {
    await fireEvent.press(button('Next'));
    expect(screen.getByLabelText(`Page ${page} of 4`)).toBeOnTheScreen();
  }
  await fireEvent.press(button('Get started'));
  expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/level'); // b20: the cards come after the language pages
});

test('the intro cards carry the Lockwords name on top', async () => {
  await render(<CardsScreen />); // b20: the intro cards have their own page after the language pages
  expect(screen.getAllByText('Lockwords', all).length).toBeGreaterThan(0);
});

// b20-practice-minutes: the words a day page (O9) is replaced by the minutes pages (practice-minutes-2a.test.tsx).
