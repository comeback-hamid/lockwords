import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { takeTutorial } from '@/review/first-round';
import { isIntroDone } from '@/review/intro';

// Found by the E2E session on the simulator, 2026-12-02 (code review A6): the app closed at the plan box opens on the
// tabs (onboarding is finished once the plan is ready). Start on Review home then opened the very first round without
// its tutorial: only onboarding set the tutorial flag. Start now sets it too, for the very first round only.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useFocusEffect: (f: () => void) => jest.requireActual('react').useEffect(f, [f]), useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { fetchRound: jest.fn(), fetchRoundItems: jest.fn(), fetchReviewHome: jest.fn(), fetchSummary: jest.fn(), swipeCard: jest.fn(), undoSwipe: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (n: number): ReviewCard => ({ id: `c${n}`, deckId: 'd1', deckTopic: 'Deck 1', word: `word ${n}`, translation: `t${n}`, example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true });
const items = Array.from({ length: 10 }, (_, i) => ({ kind: 'card' as const, card: card(i + 1) }));

beforeEach(() => {
  jest.clearAllMocks();
  takeTutorial();
  mockApi.fetchRoundItems.mockResolvedValue({ items, canLearnMore: false, cards: items.map((i) => i.card) } as never);
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 10, dueCount: 0, widgetCardOpen: false });
  mockApi.fetchSummary.mockResolvedValue(null as never);
});

test('the very first round, started from Review home, opens with the tutorial', async () => {
  jest.mocked(isIntroDone).mockResolvedValue(false);
  await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Start' })).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Start' }));
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/review/round'));
  expect(takeTutorial()).toBe(true);
});

test('any later round has no tutorial', async () => {
  jest.mocked(isIntroDone).mockResolvedValue(true);
  await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Start' })).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Start' }));
  expect(takeTutorial()).toBe(false);
});
