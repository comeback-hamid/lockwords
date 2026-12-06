import { widgetCardDue } from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { checkWidgets, setFakeInstalled } from '@/widgets/installed';

// The widget setup card between rounds does not show once the app finds a widget on the phone,
// even while the server still says the card is open (openspec widget-added-check).
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({}), useFocusEffect: () => {} }));
jest.mock('@/auth/boot', () => ({ api: { fetchReviewHome: jest.fn(), widgetAdded: jest.fn(async () => {}) } }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k), mockClear: () => kept.clear() };
});
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));

const mockApi = jest.mocked(api);

beforeEach(() => {
  jest.clearAllMocks();
  (jest.requireMock('@/platform/key-store') as { mockClear(): void }).mockClear();
  mockApi.fetchReviewHome.mockResolvedValue({ newCount: 10, dueCount: 4, fromDeckTitle: 'Your job interview', widgetCardOpen: true });
  setFakeInstalled(undefined);
});

test('no widget found: the card is due', async () => {
  setFakeInstalled({ lock: false, home: false });
  await checkWidgets();
  expect(await widgetCardDue()).toBe(true);
});

test('a widget found: the card is not due, even while the server still says open', async () => {
  setFakeInstalled({ lock: false, home: true });
  await checkWidgets();
  expect(await widgetCardDue()).toBe(false);
});
