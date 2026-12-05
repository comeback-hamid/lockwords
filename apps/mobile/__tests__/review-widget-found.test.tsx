import { render, screen, waitFor } from '@testing-library/react-native';

import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { clearKaiNotice } from '@/review/kai-notice';
import { setOpenInTab, setRound } from '@/review/round-store';
import type { ReviewHome } from '@/review/types';
import { checkWidgets, setFakeInstalled } from '@/widgets/installed';

// The widget card on Review home goes as soon as the app finds a widget on the phone (openspec widget-added-check).
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('@/auth/boot', () => ({ api: { fetchRoundItems: jest.fn(), fetchReviewHome: jest.fn(), fetchSummary: jest.fn(), fetchKaiNotice: jest.fn(), closeWidgetCard: jest.fn(), widgetAdded: jest.fn(async () => {}), fetchReviewRules: jest.fn(async () => ({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] })) } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const home: ReviewHome = { newCount: 10, dueCount: 4, fromDeckTitle: 'Your job interview', widgetCardOpen: true };

beforeEach(() => {
  jest.clearAllMocks();
  setRound([]);
  setOpenInTab(false);
  clearKaiNotice();
  mockApi.fetchReviewHome.mockResolvedValue(home);
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.fetchRoundItems.mockResolvedValue({ items: [{ kind: 'card', card: { id: 'c1', deckId: 'd1', deckTopic: 'Your job interview', word: 'w1', translation: 't', example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true } }], canLearnMore: false, cards: [] });
  mockApi.fetchSummary.mockResolvedValue({ day: '2026-12-05', name: 'Maya', streakDays: 1, today: { words: 0, minutes: 0, gotIt: 0, tooEasy: 0, easy: 0, hard: 0, known: 0, stages: [] } });
  setFakeInstalled(undefined);
});

test('no widget found: the card shows', async () => {
  setFakeInstalled({ lock: false, home: false });
  await checkWidgets();
  await render(<ReviewScreen />);
  expect(await screen.findByText('Put your hard words on your lock screen')).toBeOnTheScreen();
});

test('a widget found: no card, even while the server still says open', async () => {
  setFakeInstalled({ lock: false, home: true });
  await checkWidgets();
  await render(<ReviewScreen />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Start' })).toBeOnTheScreen());
  expect(screen.queryByText('Put your hard words on your lock screen')).toBeNull();
});
