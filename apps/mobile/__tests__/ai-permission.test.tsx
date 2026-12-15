import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import AiPermissionScreen from '@/app/ai-permission';
import TabsLayout from '@/app/(tabs)/_layout';
import { SECURE_KEYS } from '@/auth/session-storage';
import { PRIVACY_URL, TERMS_URL } from '@/config/legal';
import { agreeToAi, AI_PERMISSION_KEY, forgetAiPermission, loadAiPermission } from '@/onboarding/ai-permission';
import * as SecureStore from '@/platform/key-store';

// Hamid, 2026-12-15 (Apple's review rule 5.1.2(i)): the app says which AI companies get what the learner writes and
// says, and asks for a yes before it sends anything.
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
const mockRedirect = jest.fn();
let mockFinished = false;
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, usePathname: () => '/review', Redirect: ({ href }: { href: string }) => (mockRedirect(href), null) }));
jest.mock('expo-router/native-tabs', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Trigger = Object.assign(() => null, { Label: () => null, Icon: () => null });
  return { NativeTabs: Object.assign(() => <View testID="tabs" />, { Trigger }) };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/onboarding/finished', () => ({ useOnboardingFinished: () => mockFinished, isOnboardingFinished: () => mockFinished }));
jest.mock('@/review/dot', () => ({ useReviewDot: () => false, clearReviewDot: jest.fn() }));

const mockKept = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: async (k: string) => mockKept.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockKept.set(k, v),
  deleteItemAsync: async (k: string) => void mockKept.delete(k),
}));
const mockPreloadKai = jest.fn();
jest.mock('@/kai-tab/preload', () => ({ preloadKai: () => mockPreloadKai() }));

beforeEach(async () => {
  jest.clearAllMocks();
  mockFinished = false;
  await SecureStore.deleteItemAsync(AI_PERMISSION_KEY);
  await act(async () => forgetAiPermission());
});

test('it names both companies, what each gets, and links the privacy policy and the terms', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(<AiPermissionScreen />);
  expect(screen.getByRole('header', { name: 'Kai uses AI' })).toBeOnTheScreen();
  expect(screen.getByText(/messages, name, level and goals go to Anthropic and OpenAI/)).toBeOnTheScreen();
  expect(screen.getByText(/your voice goes to OpenAI/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('link', { name: 'Privacy policy' }));
  await fireEvent.press(screen.getByRole('link', { name: 'Terms of use' }));
  expect(open.mock.calls).toEqual([[PRIVACY_URL], [TERMS_URL]]);
  expect(await SecureStore.getItemAsync(AI_PERMISSION_KEY)).toBeNull(); // reading is not a yes
});

test('in onboarding: the yes is kept, then the promise; Back is there', async () => {
  await render(<AiPermissionScreen />);
  expect(screen.getByRole('button', { name: 'Back' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Agree and continue' }));
  expect(await SecureStore.getItemAsync(AI_PERMISSION_KEY)).toBe('1');
  expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/minutes');
});

test('a learner who finished onboarding without it: the tabs ask first, and nothing of Kai is read ahead', async () => {
  mockFinished = true;
  await loadAiPermission();
  await render(<TabsLayout />);
  expect(mockRedirect).toHaveBeenCalledWith('/ai-permission');
  expect(screen.queryByTestId('tabs')).toBeNull();
  expect(mockPreloadKai).not.toHaveBeenCalled();
});

test('that learner has no Back, and goes to the app after the yes', async () => {
  mockFinished = true;
  await render(<AiPermissionScreen />);
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Agree and continue' }));
  expect(mockRouter.replace).toHaveBeenCalledWith('/');
});

test('after the yes the tabs open, also after a restart', async () => {
  mockFinished = true;
  await agreeToAi();
  await act(async () => forgetAiPermission()); // the app was closed
  await loadAiPermission();
  await render(<TabsLayout />);
  expect(mockRedirect).not.toHaveBeenCalled();
  expect(screen.getByTestId('tabs')).toBeOnTheScreen();
});

test('a fresh install, Log out and Delete account forget the yes', () => {
  expect(SECURE_KEYS).toContain(AI_PERMISSION_KEY);
});
