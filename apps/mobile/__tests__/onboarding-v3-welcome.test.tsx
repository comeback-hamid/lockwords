import { fireEvent, render, screen } from '@testing-library/react-native';

import CardsScreen from '@/app/onboarding/cards';
import IntroScreen from '@/app/onboarding/intro';
import WordsADayScreen from '@/app/onboarding/words-a-day';
import { resetAnswers, setAnswers } from '@/onboarding/store';

// V3 batch 2 (Hamid, 2026-12-08; docs/product.md 7.0 "Onboarding"; Figma V3 O0a to O0e):
// - The welcome screen comes first: Kai, "Hello, I’m Kai", Let’s start, and "I already have an account" (opens login).
// - Then 4 intro cards with dots. Card 4 is new: "Words grow like plants" (spaced review). The V2 hello card is gone.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
const mockSaveProfile = jest.fn();
jest.mock('@/auth/boot', () => ({ api: { saveProfile: (p: unknown) => mockSaveProfile(p) } }));
jest.mock('@/review/speech-language', () => ({ saveSpeechLanguage: jest.fn(async () => {}) }));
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

test('the 4 intro cards (b20: their own page); card 4 is Words grow like plants, with every plant stage', async () => {
  await render(<CardsScreen />); // b20: the intro cards have their own page after the language pages
  expect(screen.queryByRole('header', { name: 'Hello, I’m Kai' })).toBeNull();
  for (const title of ['Your words,\non your lock screen.', 'Decks made\nfor you.', 'Review by swiping.', 'Words grow\nlike plants.']) expect(screen.getByText(title, all)).toBeTruthy();
  expect(screen.getByText('Spaced repetition: you review each word on a schedule, so it sticks.', all)).toBeTruthy();
  expect(screen.getAllByTestId('intro-plant', all)).toHaveLength(6);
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

describe('O9 words a day (V3: 20 is new, and it comes before the chat)', () => {
  test('5, 10, 15 or 20; 20 is Intense, about 10 minutes; Continue saves it, then the Kai chat', async () => {
    setAnswers({ learning: { code: 'en', name: 'English' }, speaks: { code: 'es', name: 'Spanish' }, level: 'intermediate', goal: 'work' });
    mockSaveProfile.mockImplementation(async (p: unknown) => p);
    await render(<WordsADayScreen />);
    for (const name of ['5 words', '10 words', '15 words', '20 words']) expect(screen.getByRole('radio', { name })).toBeOnTheScreen();
    expect(screen.getByText('Intense · about 10 minutes')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: '20 words' }));
    await fireEvent.press(button('Continue'));
    expect(mockSaveProfile).toHaveBeenCalledWith(expect.objectContaining({ wordsPerDay: 20 }));
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/kai');
  });
});
