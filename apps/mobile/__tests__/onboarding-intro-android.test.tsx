import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import IntroScreen from '@/app/onboarding/intro';
import { SwipeDemo } from '@/onboarding/swipe-demo';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { saveProfile: jest.fn() } }));
jest.mock('@/review/speech-language', () => ({ saveSpeechLanguage: jest.fn(async () => {}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

// Android has no lock screen widgets: the HARD stamp on intro card 4 says "home screen" there, as the stamp on the
// real card (review.stamp.hardNoteHome) and the tutorial's Hard step (#159) do (found on the round-4 Android run,
// 2026-12-05).
const all = { includeHiddenElements: true };

test('Android: the intro HARD stamp says home screen', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await render(<SwipeDemo />);
  expect(screen.getByText('MORE REVIEW · ON YOUR HOME SCREEN', all)).toBeTruthy();
  expect(screen.queryByText('MORE REVIEW · ON YOUR LOCK SCREEN', all)).toBeNull();
});

test('iOS: the intro HARD stamp still says lock screen', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await render(<SwipeDemo />);
  expect(screen.getByText('MORE REVIEW · ON YOUR LOCK SCREEN', all)).toBeTruthy();
});

// Intro card 1's title (O0b; card 2 in V2) follows the same rule (round 3, part E): Android says home screen where iOS says lock screen.
test('Android: the intro card title says home screen', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await render(<IntroScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Let’s start' })); // // V3 batch 2 (Hamid's yes, 2026-12-08): the welcome screen comes first
  expect(screen.getByText('Your words,\non your home screen.', all)).toBeTruthy();
  expect(screen.queryByText('Your words,\non your lock screen.', all)).toBeNull();
});

test('iOS: the intro card title still says lock screen', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await render(<IntroScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Let’s start' }));
  expect(screen.getByText('Your words,\non your lock screen.', all)).toBeTruthy();
});
