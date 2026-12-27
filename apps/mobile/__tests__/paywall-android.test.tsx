import { act, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';
import Purchases from 'react-native-purchases';

import PaywallScreen from '@/app/paywall';
import { createFakeStore } from '@/paywall/fake-store';
import { createStoreForTests, freeDays, storeKey } from '@/paywall/revenuecat.android';
import { setStoreForTests } from '@/paywall/store';
import { paywallLook } from '@/theme/theme';

// paywall-android (Hamid, 2026-12-21 "turn it on for android"): Android buys Pro through Google Play with RevenueCat,
// like the iPhone. Google gives the free week in a "free phase" of the plan, and only shows offers a learner may get.
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useRouter: () => ({ back: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => ({ from: 'minutes_used' }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/auth/boot', () => ({ api: { fetchHardWords: jest.fn(async () => []) } }));
jest.mock('@/review/round-store', () => ({ getRound: jest.fn(() => ({ cards: [] })) }));
jest.mock('@/notifications/device', () => ({ permission: jest.fn(async () => 'granted'), askPermission: jest.fn(async () => 'granted') }));
jest.mock('@/notifications/trial', () => ({ keepTrialReminder: jest.fn(async () => {}) }));

const sdk = jest.mocked(Purchases);
const os = Platform.OS;
const week = { billingPeriod: { unit: 'WEEK', value: 1, iso8601: 'P1W' }, billingCycleCount: 1, price: { formatted: 'Free', amountMicros: 0, currencyCode: 'USD' } };
const product = { identifier: 'lockwords_pro_yearly:yearly', priceString: '$49.99', pricePerWeekString: '$0.96', price: 49.99, currencyCode: 'USD', introPrice: null, defaultOption: { freePhase: week } };
const plan = { identifier: '$rc_annual', product };

beforeEach(() => {
  jest.clearAllMocks();
  sdk.setAttributes.mockResolvedValue(undefined);
  sdk.getOfferings.mockResolvedValue({ current: { annual: plan, availablePackages: [plan] } } as never);
});
afterEach(() => {
  Platform.OS = os;
});

test('each phone takes its own RevenueCat key; the web has none', () => {
  expect(storeKey('android', { ios: 'appl_x', android: 'goog_y' })).toBe('goog_y');
  expect(storeKey('ios', { ios: 'appl_x', android: 'goog_y' })).toBe('appl_x');
  expect(storeKey('web', { ios: 'appl_x', android: 'goog_y' })).toBe('');
});

test('Android connects with the Google key', async () => {
  await createStoreForTests({ os: 'android', apiKey: 'goog_y' }).link('user-1');
  expect(sdk.configure).toHaveBeenCalledWith({ apiKey: 'goog_y', appUserID: 'user-1' });
});

test('Google’s free week: the plan’s free phase; a paid first phase is not free', () => {
  expect(freeDays(product as never)).toBe(7);
  expect(freeDays({ introPrice: null, defaultOption: { freePhase: { ...week, billingPeriod: { unit: 'DAY', value: 3, iso8601: 'P3D' } } } } as never)).toBe(3);
  expect(freeDays({ introPrice: null, defaultOption: { freePhase: null } } as never)).toBeNull();
  expect(freeDays({ introPrice: null, defaultOption: null } as never)).toBeNull();
});

test('Android offer: Google only offers the free week to who may have it, so nothing else is asked', async () => {
  const store = createStoreForTests({ os: 'android', apiKey: 'goog_y' });
  await store.link('user-1');
  expect(await store.offer()).toEqual({ productId: 'lockwords_pro_yearly:yearly', price: '$49.99', weekPrice: '$0.96', trialDays: 7, amount: 49.99, currency: 'USD' });
  expect(sdk.checkTrialOrIntroductoryPriceEligibility).not.toHaveBeenCalled();
  sdk.getOfferings.mockResolvedValue({ current: { annual: { ...plan, product: { ...product, defaultOption: { freePhase: null } } }, availablePackages: [] } } as never);
  expect((await store.offer()).trialDays).toBeNull();
});

test('the yearly plan is found by its Google name too (product:base plan)', async () => {
  sdk.getOfferings.mockResolvedValue({ current: { annual: null, availablePackages: [plan] } } as never);
  const store = createStoreForTests({ os: 'android', apiKey: 'goog_y' });
  await store.link('user-1');
  expect((await store.offer()).productId).toBe('lockwords_pro_yearly:yearly');
});

test('Android step 1 shows the home screen, never a lock screen', async () => {
  Platform.OS = 'android';
  setStoreForTests(createFakeStore());
  await render(<PaywallScreen />);
  await act(async () => {});
  expect(screen.getByText('Review words on your home screen')).toBeOnTheScreen();
  expect(screen.queryByText('Review words on your lock screen')).toBeNull();
  expect(screen.getByTestId('paywall-phone-home')).toBeOnTheScreen();
});

test('the phone picture: the wallpaper fills the whole screen of the phone, with no dark band at the right', async () => {
  // "100%" was measured without the screen's side padding, so the wallpaper ended 20 points early (2026-12-27).
  Platform.OS = 'android';
  setStoreForTests(createFakeStore());
  await render(<PaywallScreen />);
  await act(async () => {});
  const { width, height, frame } = paywallLook.phone;
  const wallpaper = StyleSheet.flatten(screen.getByTestId('paywall-phone-wallpaper', { includeHiddenElements: true }).props.style);
  expect(wallpaper).toMatchObject({ width: width - 2 * frame, height: height - frame });
});
