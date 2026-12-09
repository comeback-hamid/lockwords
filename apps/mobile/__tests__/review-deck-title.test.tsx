import { act, render, screen } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { setLanguage } from '@/i18n';
import { applyAppLanguage } from '@/i18n/app-language';
import { setRound } from '@/review/round-store';

// The deck's name on the review card follows the app's language, like the Decks tab and Review home
// (docs/product.md 7.6; found in the Persian video, 2026-12-03).
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn(async () => ({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] })) } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/platform/key-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => {}), deleteItemAsync: jest.fn(async () => {}) }));

const card = (over: Partial<ReviewCard> = {}): ReviewCard => ({ id: 'c1', deckId: 'd1', deckTopic: 'At the airport', deckTitleTranslation: 'در فرودگاه', word: 'boarding pass', translation: 'کارت پرواز', example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true, ...over });
const sara = { nativeLanguage: 'fa', learningLanguage: 'en', level: 'beginner', appLanguage: null } as const;

afterEach(async () => {
  await act(async () => {
    applyAppLanguage({});
    setLanguage('en');
  });
});

// V3 batch 1 (Hamid's yes, 2026-12-08): the chip on the card became the "<name> deck ›" link in the top bar.
test('the app in the learner’s own language: the deck link shows the translated deck name', async () => {
  await act(async () => applyAppLanguage(sara));
  setRound([card()]);
  await render(<RoundScreen />);
  expect(screen.getByText(/در فرودگاه/)).toBeOnTheScreen();
  expect(screen.queryByText(/At the airport/)).toBeNull();
});

test('the app in the learned language: the deck link shows the deck name as it is', async () => {
  await act(async () => applyAppLanguage({ ...sara, appLanguage: 'target' }));
  setRound([card()]);
  await render(<RoundScreen />);
  expect(screen.getByText(/At the airport/)).toBeOnTheScreen();
  expect(screen.queryByText(/در فرودگاه/)).toBeNull();
});

test('a deck with no translation keeps its name, also in the learner’s own language', async () => {
  await act(async () => applyAppLanguage(sara));
  setRound([card({ deckTitleTranslation: undefined })]);
  await render(<RoundScreen />);
  expect(screen.getByText(/At the airport/)).toBeOnTheScreen();
});

// Figma PR1, PR2b, PR3, PR4: a quick check shows its word's deck link too (walkthrough 2026-12-08: it was empty).
test('a quick check shows its word’s deck link', async () => {
  await act(async () => applyAppLanguage({ ...sara, appLanguage: 'target' }));
  const c = card();
  setRound([{ kind: 'check', card: c, check: { id: 'k1', cardId: c.id, type: 'meaning', word: c.word, prompt: c.word, options: ['a', 'b', 'c'], answer: 0, optionsIn: 'native' } }]);
  await render(<RoundScreen />);
  expect(screen.getByRole('link', { name: /At the airport/ })).toBeOnTheScreen();
});
