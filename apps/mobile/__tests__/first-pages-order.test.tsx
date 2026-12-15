import { act, render, screen } from '@testing-library/react-native';

import TabsLayout from '@/app/(tabs)/_layout';
import { agreeToAi, AI_PERMISSION_KEY, forgetAiPermission, loadAiPermission } from '@/onboarding/ai-permission';
import { answerPaywall } from '@/paywall/open';
import { FIRST_PAYWALL_KEY } from '@/paywall/try-pro';

// "Kai uses AI" and the paywall each show once, and never on top of each other (2026-12-15). The tabs stay closed until
// the yes, and the paywall after the first session opens from inside the tabs.
const mockPush = jest.fn();
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (to: unknown) => mockPush(to) }, usePathname: () => '/review', Redirect: ({ href }: { href: string }) => (mockRedirect(href), null) }));
jest.mock('expo-router/native-tabs', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Trigger = Object.assign(() => null, { Label: () => null, Icon: () => null });
  // Stands for the Review tab at the end of the very first session: it calls the real rule.
  function Tabs() {
    useEffect(() => void jest.requireActual<typeof import('@/paywall/try-pro')>('@/paywall/try-pro').firstRoundPaywall(), []);
    return <View testID="tabs" />;
  }
  return { NativeTabs: Object.assign(Tabs, { Trigger }) };
});
jest.mock('@/onboarding/finished', () => ({ useOnboardingFinished: () => true, isOnboardingFinished: () => true }));
jest.mock('@/review/dot', () => ({ useReviewDot: () => false, clearReviewDot: jest.fn() }));
jest.mock('@/kai-tab/preload', () => ({ preloadKai: jest.fn() }));
jest.mock('@/access/access', () => ({ accessNow: () => ({ limited: true }), markBought: jest.fn(async () => {}) }));
jest.mock('@/auth/save-ask', () => ({ askToSaveAfterPurchase: jest.fn(async () => {}) }));
jest.mock('@/paywall/store', () => ({ canSell: () => true }));
const mockKept = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: async (k: string) => mockKept.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockKept.set(k, v),
  deleteItemAsync: async (k: string) => void mockKept.delete(k),
}));
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

test('a learner who finished onboarding before: the AI page alone, after the yes the paywall, and neither comes again', async () => {
  await loadAiPermission();
  const first = await render(<TabsLayout />);
  await settle();
  expect(mockRedirect).toHaveBeenCalledWith('/ai-permission');
  expect(mockPush).not.toHaveBeenCalled(); // no paywall over or under the AI page
  expect(mockKept.has(FIRST_PAYWALL_KEY)).toBe(false); // and its one time is not used up

  mockRedirect.mockClear();
  await act(async () => agreeToAi());
  await settle();
  expect(screen.getByTestId('tabs')).toBeOnTheScreen();
  expect(mockPush.mock.calls).toEqual([[{ pathname: '/paywall', params: { from: 'first_round' } }]]);
  expect(mockRedirect).not.toHaveBeenCalled();
  await act(async () => answerPaywall('closed'));
  await first.unmount();

  // The app is closed and opened again.
  await act(async () => forgetAiPermission());
  await loadAiPermission();
  expect(mockKept.get(AI_PERMISSION_KEY)).toBe('1');
  await render(<TabsLayout />);
  await settle();
  expect(mockRedirect).not.toHaveBeenCalled();
  expect(mockPush).toHaveBeenCalledTimes(1);
});
