// Hamid, 2026-12-08: onboarding still had the V2 pictures (grey line drawings, a light lock screen, the cloud on Log in).
// The V3 file (Figma r8NCAP58oDg6gIE0vaaFjl, page 1 · Onboarding) has paper-cut pictures and Kai in his V3 poses.
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import IntroScreen from '@/app/onboarding/intro';
import LoginScreen from '@/app/login';
import { resetAnswers } from '@/onboarding/store';
import { colors } from '@/theme/theme';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }) }));

const all = { includeHiddenElements: true };
const kaiIn = (id: string) => within(screen.getByTestId(id, all)).getByTestId('kai-canvas', all).props.state;
const source = (el: { props: Record<string, unknown> }) => [el.props.source].flat()[0];
const picture = (id: string) => source(screen.getByTestId(id, all));

beforeEach(() => resetAnswers());

async function openCards() {
  await render(<IntroScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Let’s start' }));
}

test('each intro card has Kai in the Figma pose: holding a word, idle, idle, proud (the heart)', async () => {
  await openCards();
  expect(kaiIn('intro-kai-1')).toBe('reading'); // O0b "Kai / New word"
  expect(kaiIn('intro-kai-2')).toBe('idle'); // O0c "Kai / Idle"
  expect(kaiIn('intro-kai-4')).toBe('proud'); // O0e "Kai / Mastered"
});

test('card 1: the lock screen is the dark green one, with the word on a see-through widget and a seed', async () => {
  await openCards();
  expect(screen.getByTestId('lock-screen', all)).toHaveStyle({ backgroundColor: '#24512a' });
  expect(screen.getByTestId('lock-plant', all)).toHaveAccessibleName(/^Seed/);
});

test('card 2: the V3 paper deck pictures; only the started deck has a bar, no level squares', async () => {
  await openCards();
  const pictures = screen.getAllByTestId('intro-deck-picture', all).map(source);
  expect(pictures).toEqual([require('../assets/intro/v3-deck-work.png'), require('../assets/intro/v3-deck-eating-out.png'), require('../assets/intro/v3-deck-trip.png')]);
  expect(screen.getAllByTestId('intro-deck-bar', all)).toHaveLength(1);
  expect(screen.queryAllByTestId('level-chain', all)).toHaveLength(0);
});

test('card 3: the swipe card has the V3 café picture and no deck tag', async () => {
  await openCards();
  expect(picture('demo-card-picture')).toEqual(require('../assets/intro/v3-card-tip.jpg'));
  expect(screen.getAllByText('Eating out', all)).toHaveLength(1); // the deck row on card 2 only
});

test('Log in (Figma P3 6062:15934): Kai says hello in a soft square, not the V2 cloud picture', async () => {
  await render(<LoginScreen />);
  expect(screen.getByTestId('login-kai', all)).toHaveStyle({ width: 260, height: 260, backgroundColor: colors.chip });
  expect(kaiIn('login-kai')).toBe('greeting');
});
