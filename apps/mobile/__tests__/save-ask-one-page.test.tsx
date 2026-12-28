import { act, render } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { setMe } from '@/auth/me-store';
import { askToSaveAfterPurchase } from '@/auth/save-ask';
import { SaveAskPopup } from '@/auth/save-ask-popup';

// 2026-12-28: after a purchase the log in page opens. Google's sheet sends the app to the back; when it came back, a
// second log in page opened over the first (and the second log in removed the account). One page at a time.
let mockPath = '/review';
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, usePathname: () => mockPath }));
const mockRouter = { push: (...a: unknown[]) => mockPush(...a) };
const mockKept = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockKept.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockKept.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockKept.delete(k)),
}));
jest.mock('@/rate/state', () => ({ readRateState: jest.fn(async () => ({ days: 0, lastDay: null })) }));
jest.mock('@/analytics', () => ({ track: jest.fn() }));

const toFront: ((s: string) => void)[] = [];
const comeBack = () => act(async () => toFront.forEach((l) => l('active')));
beforeEach(() => {
  mockPath = '/review';
  mockPush.mockClear();
  mockKept.clear();
  toFront.length = 0;
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, l: (s: string) => void) => {
    toFront.push(l);
    return { remove: () => void toFront.splice(toFront.indexOf(l), 1) };
  }) as never);
  setMe({ id: 'a', isGuest: true } as never);
});
afterEach(() => act(() => setMe(null)));

test('back from the Google sheet: no second log in page', async () => {
  const view = await render(<SaveAskPopup />);
  await act(async () => askToSaveAfterPurchase());
  expect(mockPush).toHaveBeenCalledTimes(1);
  mockPath = '/login';
  await view.rerender(<SaveAskPopup />);
  await comeBack();
  expect(mockPush).toHaveBeenCalledTimes(1);
});

test('the purchase and the app coming back at the same moment: one page', async () => {
  await render(<SaveAskPopup />);
  await act(async () => {
    const asked = askToSaveAfterPurchase();
    await asked;
    toFront.forEach((l) => l('active'));
  });
  expect(mockPush).toHaveBeenCalledTimes(1);
});

test('closed without a log in: it asks again when the app comes back', async () => {
  const view = await render(<SaveAskPopup />);
  await act(async () => askToSaveAfterPurchase());
  mockPath = '/login';
  await view.rerender(<SaveAskPopup />);
  mockPath = '/review';
  await view.rerender(<SaveAskPopup />);
  await comeBack();
  expect(mockPush).toHaveBeenCalledTimes(2);
});

test.each(['/login', '/login-email', '/login-callback', '/welcome-back'])('on %s: never another one on top', async (path) => {
  mockPath = path;
  await render(<SaveAskPopup />);
  await act(async () => askToSaveAfterPurchase());
  await comeBack();
  expect(mockPush).not.toHaveBeenCalled();
});
