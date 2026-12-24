import { act, fireEvent, render, screen } from '@testing-library/react-native';

import TabsLayout from '@/app/(tabs)/_layout';
import WouldPayScreen from '@/app/onboarding/would-pay';
import { AI_PAGE_KEY, AI_PERMISSION_KEY, forgetAiPermission, loadAiPage, loadAiPermission } from '@/onboarding/ai-permission';
import { resetAnswers } from '@/onboarding/store';

// Hamid, 2026-12-15: the page "Kai uses AI" can be shown or hidden from the server (AI_PERMISSION_PAGE), with no new app.
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, usePathname: () => '/review', Redirect: ({ href }: { href: string }) => (mockRedirect(href), null) }));
jest.mock('expo-router/native-tabs', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Trigger = Object.assign(() => null, { Label: () => null, Icon: () => null });
  return { NativeTabs: Object.assign(() => <View testID="tabs" />, { Trigger }) };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/onboarding/finished', () => ({ useOnboardingFinished: () => true, isOnboardingFinished: () => true }));
jest.mock('@/review/dot', () => ({ useReviewDot: () => false, clearReviewDot: jest.fn() }));
jest.mock('@/kai-tab/preload', () => ({ preloadKai: jest.fn() }));
const mockKept = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: async (k: string) => mockKept.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockKept.set(k, v),
  deleteItemAsync: async (k: string) => void mockKept.delete(k),
}));

const realFetch = global.fetch;
const mockFetch = jest.fn();
const server = (body: unknown, ok = true) => mockFetch.mockResolvedValue({ ok, json: async () => body });
const start = async () => {
  await act(async () => {
    await loadAiPermission();
    await loadAiPage();
  });
};
const answerWouldPay = async () => {
  await render(<WouldPayScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'No, only free apps' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
};

beforeEach(async () => {
  jest.clearAllMocks();
  mockKept.clear();
  resetAnswers();
  global.fetch = mockFetch as typeof fetch;
  await act(async () => forgetAiPermission());
});
afterAll(() => void (global.fetch = realFetch));

test('shown: the tabs ask first, and onboarding has the page', async () => {
  server({ aiPermission: true });
  await start();
  expect(mockFetch.mock.calls[0][0]).toMatch(/\/app-settings$/);
  await render(<TabsLayout />);
  expect(mockRedirect).toHaveBeenCalledWith('/ai-permission');
  await answerWouldPay();
  expect(mockRouter.push).toHaveBeenCalledWith('/ai-permission');
});

test('hidden: the tabs open, onboarding goes on to the promise, and no yes is saved', async () => {
  server({ aiPermission: false });
  await start();
  await render(<TabsLayout />);
  expect(mockRedirect).not.toHaveBeenCalled();
  expect(screen.getByTestId('tabs')).toBeOnTheScreen();
  await answerWouldPay();
  expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/minutes');
  expect(mockKept.has(AI_PERMISSION_KEY)).toBe(false);
});

test('hidden, then shown again: a learner who never said yes is asked at the next start', async () => {
  server({ aiPermission: false });
  await start();
  server({ aiPermission: true });
  await start();
  await render(<TabsLayout />);
  expect(mockRedirect).toHaveBeenCalledWith('/ai-permission');
});

test('no connection: the last answer counts; with none, the page shows', async () => {
  mockFetch.mockRejectedValue(new Error('offline'));
  await start();
  const first = await render(<TabsLayout />);
  expect(mockRedirect).toHaveBeenCalledWith('/ai-permission');
  await first.unmount();
  mockRedirect.mockClear();
  mockKept.set(AI_PAGE_KEY, 'off');
  await start();
  await render(<TabsLayout />);
  expect(mockRedirect).not.toHaveBeenCalled();
});

test('an older server, which does not know the question: the page shows', async () => {
  server({ error: 'not found' }, false);
  await start();
  await render(<TabsLayout />);
  expect(mockRedirect).toHaveBeenCalledWith('/ai-permission');
});

test('a server that never answers: the app goes on by itself after a short wait', async () => {
  jest.useFakeTimers();
  mockFetch.mockImplementation((_url, { signal }: { signal: AbortSignal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('stopped')))));
  await act(async () => {
    await loadAiPermission();
    const asked = loadAiPage();
    await jest.advanceTimersByTimeAsync(3000);
    await asked;
  });
  jest.useRealTimers();
  await render(<TabsLayout />);
  expect(mockRedirect).toHaveBeenCalledWith('/ai-permission');
});

// Seen on Android, 2026-12-24: the answer came after the short wait, and a hidden page was shown.
test('a slow connection: an answer that comes after the short wait still counts in onboarding', async () => {
  jest.useFakeTimers();
  mockFetch.mockImplementation(() => new Promise((yes) => setTimeout(() => yes({ ok: true, json: async () => ({ aiPermission: false }) }), 6000)));
  await act(async () => {
    await loadAiPermission();
    const asked = loadAiPage();
    await jest.advanceTimersByTimeAsync(3000);
    await asked; // the app goes on, the question stays open
    await jest.advanceTimersByTimeAsync(4000);
  });
  jest.useRealTimers();
  await answerWouldPay();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/minutes');
  expect(mockKept.get(AI_PAGE_KEY)).toBe('off');
});

test('opened with no connection, online again at "Would you pay": it is asked again there', async () => {
  mockFetch.mockRejectedValue(new Error('offline'));
  await start();
  server({ aiPermission: false });
  await answerWouldPay();
  expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/minutes');
});
