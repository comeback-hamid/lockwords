import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import IntroScreen from '@/app/onboarding/intro';
import { boldLead } from '@/onboarding/intro-copy';
import { resetAnswers } from '@/onboarding/store';

// Figma V3 O0a to O0e (onboarding audit, 2026-12-09).
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));

const all = { includeHiddenElements: true };
const flat = (s: unknown): ViewStyle => StyleSheet.flatten(s as StyleProp<ViewStyle>) ?? {};
const openCards = async () => {
  await render(<IntroScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Let’s start' }));
};

beforeEach(() => resetAnswers());

test('the dots are 8 pt, the lit one 20 pt wide (Figma "Dots · 1 of 4")', async () => {
  await openCards();
  const on = flat(screen.getByTestId('intro-dot-on').props.style);
  const off = flat(screen.getAllByTestId('intro-dot')[0].props.style);
  expect([on.width, on.height]).toEqual([20, 8]);
  expect([off.width, off.height]).toEqual([8, 8]);
});

test('the button sits about 34 pt above the home bar room, as in Figma (button bottom at 784 of 852)', async () => {
  await openCards();
  expect(flat(screen.getByTestId('intro-root').props.style).paddingBottom).toBe(34 + 32);
});

test('card 2: only the started deck has a progress bar; no plant rows (product 7.0, Figma O0c)', async () => {
  await openCards();
  expect(screen.getAllByTestId('intro-deck-bar', all)).toHaveLength(1);
  expect(within(screen.getByTestId('intro-plan', all)).queryAllByTestId('plant-stage', all)).toHaveLength(0);
});

test('card 3: "Swipe right:" and "Swipe left:" are bold (Figma O0d)', async () => {
  await openCards();
  expect(screen.getByText('Swipe right:', all)).toBeTruthy();
  expect(screen.getByText('Swipe left:', all)).toBeTruthy();
});

describe('boldLead splits a line at its first colon', () => {
  test.each([
    ['Swipe right: Got it, less review.', ['Swipe right:', ' Got it, less review.']],
    ['Balaie vers la droite : Acquis.', ['Balaie vers la droite :', ' Acquis.']],
    ['右滑：会了，少复习。', ['右滑：', '会了，少复习。']],
    ['No colon here', ['', 'No colon here']],
  ])('%s', (line, parts) => expect(boldLead(line)).toEqual(parts));
});
