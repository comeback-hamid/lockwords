import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, Vibration } from 'react-native';

import type { ReviewCard } from '@/api/client';
import CardsScreen from '@/app/onboarding/cards';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { SwipeDemo } from '@/onboarding/swipe-demo';
import { startFirstRound, takeTutorial } from '@/review/first-round';
import { resetSaves } from '@/review/saver';

// Hamid, 2026-12-12: never promise a lock screen to a learner who cannot have one.
// iPhone: lock screen (and home screen). Android: home screen only. Web: no widget at all, so no lock screen and no
// home screen. These screens are drawn whole (hidden parts too: every intro card, every stamp) and searched.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, Redirect: () => null, useRouter: () => mockRouter, useLocalSearchParams: () => ({ tutorial: '1' }) }));
jest.mock('@/auth/boot', () => ({ api: { saveProfile: jest.fn(), swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn(), fetchRoundItems: jest.fn() } }));
jest.mock('@/review/speech-language', () => ({ ...jest.requireActual('@/review/speech-language'), saveSpeechLanguage: jest.fn(async () => {}) }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => false), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
// The keys need a real browser window; not part of this test.
jest.mock('@/platform/round-keys', () => ({ ...jest.requireActual('@/platform/round-keys'), useRoundKeys: () => {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (i: number, word: string): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Eating out', word, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true });
const two = [card(1, 'leave a tip'), card(2, 'the bill')];

// Everything drawn: texts and screen reader names, visible or not.
const drawn = () => JSON.stringify(screen.toJSON());
const LOCK = /lock ?screen/i;
const UNLOCK = /unlock/i; // fine on Android (the home screen shows after you unlock), not in a browser
const HOME = /home ?screen/i;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {});
});

// The four intro cards (b20: their own page, after the language pages).
async function intro() {
  await render(<CardsScreen />);
  expect(screen.getByTestId('intro-cards')).toBeTruthy();
}

async function tutorialRound() {
  resetSaves();
  takeTutorial();
  mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] });
  mockApi.fetchRoundItems.mockResolvedValue({ items: two.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards: two });
  expect(await startFirstRound()).toBe(true);
  await render(<RoundScreen />);
  await fireEvent.press(screen.getByTestId('review-card')); // the tutorial's step 2: the Hard swipe and its stamp
  expect(screen.getByTestId('tutorial-tip')).toHaveTextContent('Swipe left\nif it’s hard');
}

describe.each(['android', 'web'] as const)('%s', (os) => {
  beforeEach(() => jest.replaceProperty(Platform, 'OS', os));

  test('the intro cards promise no lock screen', async () => {
    await intro();
    expect(drawn()).not.toMatch(LOCK);
  });

  test('the intro swipe demo promises no lock screen', async () => {
    await render(<SwipeDemo />);
    expect(drawn()).not.toMatch(LOCK);
  });

  test('the first round (tutorial and stamps) promises no lock screen', async () => {
    await tutorialRound();
    expect(drawn()).not.toMatch(LOCK);
  });
});

describe('web: no widget, so no home screen either', () => {
  beforeEach(() => jest.replaceProperty(Platform, 'OS', 'web'));

  test('the intro has no drawn phone and no home screen', async () => {
    await intro();
    expect(drawn()).not.toMatch(HOME);
    expect(drawn()).not.toMatch(UNLOCK);
    expect(screen.queryByTestId('intro-kai-1', { includeHiddenElements: true })).toBeNull(); // card 1 (the phone) is left out
    expect(screen.getAllByTestId(/^intro-dot/)).toHaveLength(3);
  });

  test('the swipe demo and the first round say no home screen', async () => {
    await render(<SwipeDemo />);
    expect(drawn()).not.toMatch(HOME);
    screen.unmount();
    await tutorialRound();
    expect(drawn()).not.toMatch(HOME);
  });
});

test('iPhone: the lock screen promise stays', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await intro();
  expect(drawn()).toMatch(/lock screen/);
});
