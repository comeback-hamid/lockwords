import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import CardsScreen from '@/app/onboarding/cards';
import { boldAfterColon } from '@/onboarding/intro-copy';
import { resetAnswers } from '@/onboarding/store';
import { type } from '@/theme/theme';

// Figma V3 O0a to O0e (onboarding audit, 2026-12-09).
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));

const all = { includeHiddenElements: true };
const flat = (s: unknown): ViewStyle => StyleSheet.flatten(s as StyleProp<ViewStyle>) ?? {};
const openCards = async () => {
  await render(<CardsScreen />); // b20: the intro cards have their own page after the language pages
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

// Build 12 feedback, item 81 (Hamid, 2026-12-09): what the swipe does is the bold part, not "Swipe right:".
test('card 3: "less review" and "more review" are bold', async () => {
  await openCards();
  const bold = type.bodyStrong.fontFamily;
  expect((flat(screen.getByText('less review', all).props.style) as { fontFamily?: string }).fontFamily).toBe(bold);
  expect((flat(screen.getByText('more review', all).props.style) as { fontFamily?: string }).fontFamily).toBe(bold);
  expect(screen.queryByText('Swipe right:', all)).toBeNull(); // the lead is plain text inside its line
});

describe('boldAfterColon splits a line at its first colon: the part after it is bold', () => {
  test.each([
    ['Swipe right: less review', ['Swipe right: ', 'less review']],
    ['Balaie vers la droite : moins de révisions', ['Balaie vers la droite : ', 'moins de révisions']],
    ['右滑：少复习', ['右滑：', '少复习']],
    ['No colon here', ['No colon here', '']],
  ])('%s', (line, parts) => expect(boldAfterColon(line)).toEqual(parts));
});

// Build 12 feedback, items 80 and 82.
test('card 1: the whole phone shows, with round corners all around and its home bar', async () => {
  await openCards();
  const phone = flat(screen.getByTestId('lock-screen', all).props.style);
  expect(phone.borderRadius).toBeGreaterThan(0);
  expect(phone.width).toBeLessThan(220);
  expect(Number(phone.height) / Number(phone.width)).toBeGreaterThan(1.8);
  expect(screen.getByTestId('lock-home-bar', all)).toBeTruthy();
});

test('card 4: the time under each plant stage, and a line that names spaced repetition', async () => {
  await openCards();
  const times = screen.getAllByTestId('intro-plant-time', all).map((el) => el.props.children);
  // b20-grow-intro: the labels of Hamid's design ("New word"; it was "New words").
  expect(times).toEqual(['New word', '1 day', '3 days', '1 week', '1 month', 'Mastered']);
  expect(screen.getByText(/^Spaced repetition: /, all)).toBeTruthy();
});
