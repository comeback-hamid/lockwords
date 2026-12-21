import Purchases, { PURCHASES_ERROR_CODE as CODE } from 'react-native-purchases';

import { createStoreForTests, freeDays } from '@/paywall/revenuecat.ios';
import * as none from '@/paywall/revenuecat';

// What the app hands to RevenueCat, and how its answers are read (src/paywall/revenuecat.ios.ts).
const sdk = jest.mocked(Purchases);
const intro = { price: 0, priceString: '$0.00', cycles: 1, period: 'P1W', periodUnit: 'WEEK', periodNumberOfUnits: 1 };
const product = { identifier: 'lockwords_pro_yearly', priceString: '$49.99', pricePerWeekString: '$0.96', price: 49.99, currencyCode: 'USD', introPrice: intro };
const annual = { identifier: '$rc_annual', product };
const info = (over: object | null) => ({ entitlements: { active: over ? { pro: { periodType: 'TRIAL', willRenew: true, ...over } } : {} } });
const fails = (code: string, userCancelled = false) => Object.assign(new Error('x'), { code, userCancelled });

beforeEach(() => {
  jest.resetAllMocks();
  sdk.setAttributes.mockResolvedValue(undefined);
  sdk.getOfferings.mockResolvedValue({ current: { annual, availablePackages: [annual] } } as never);
  sdk.checkTrialOrIntroductoryPriceEligibility.mockResolvedValue({ lockwords_pro_yearly: { status: 2 } } as never);
});
async function linked() {
  const store = createStoreForTests();
  await store.link('user-1');
  return store;
}

test('the learner is our own user id; another learner is a log in, the same one nothing', async () => {
  const store = await linked();
  expect(sdk.configure).toHaveBeenCalledWith({ apiKey: expect.any(String), appUserID: 'user-1' });
  expect(sdk.setAttributes).toHaveBeenCalledWith({ $posthogUserId: 'user-1' });
  await store.link('user-1');
  expect(sdk.logIn).not.toHaveBeenCalled();
  await store.link('user-2');
  expect(sdk.logIn).toHaveBeenCalledWith('user-2');
  expect(sdk.configure).toHaveBeenCalledTimes(1);
});
test('no learner yet: nothing can be bought for nobody', async () => {
  const store = createStoreForTests();
  await expect(store.offer()).rejects.toThrow();
  expect(await store.buy()).toEqual({ kind: 'failed', reason: 'offline' });
  expect(sdk.purchasePackage).not.toHaveBeenCalled();
});
test('the offer: the store’s texts, and the free days only for a learner Apple still gives them to', async () => {
  const store = await linked();
  expect(await store.offer()).toEqual({ productId: 'lockwords_pro_yearly', price: '$49.99', weekPrice: '$0.96', trialDays: 7, amount: 49.99, currency: 'USD' });
  for (const status of [0, 1, 3]) {
    sdk.checkTrialOrIntroductoryPriceEligibility.mockResolvedValue({ lockwords_pro_yearly: { status } } as never);
    expect((await store.offer()).trialDays).toBeNull();
  }
});
test('free days: a week, 3 days; a cheap first month is not free', () => {
  expect(freeDays({ introPrice: intro } as never)).toBe(7);
  expect(freeDays({ introPrice: { ...intro, periodUnit: 'DAY', periodNumberOfUnits: 3 } } as never)).toBe(3);
  expect(freeDays({ introPrice: { ...intro, price: 0.99 } } as never)).toBeNull();
  expect(freeDays({ introPrice: null } as never)).toBeNull();
});
test('bought: a trial, or a paid year', async () => {
  const store = await linked();
  sdk.purchasePackage.mockResolvedValue({ customerInfo: info({}) } as never);
  expect(await store.buy()).toEqual({ kind: 'bought', trial: true });
  expect(sdk.purchasePackage).toHaveBeenCalledWith(annual);
  sdk.purchasePackage.mockResolvedValue({ customerInfo: info({ periodType: 'NORMAL' }) } as never);
  expect(await store.buy()).toEqual({ kind: 'bought', trial: false });
});
test.each([
  [fails(CODE.PURCHASE_CANCELLED_ERROR, true), { kind: 'cancelled' }],
  [fails(CODE.PAYMENT_PENDING_ERROR), { kind: 'waiting' }],
  [fails(CODE.NETWORK_ERROR), { kind: 'failed', reason: 'offline' }],
  [fails(CODE.PURCHASE_NOT_ALLOWED_ERROR), { kind: 'failed', reason: 'not_allowed' }],
  [fails(CODE.STORE_PROBLEM_ERROR), { kind: 'failed', reason: 'store' }],
  [fails(CODE.UNKNOWN_ERROR), { kind: 'failed', reason: 'other' }],
])('not bought: %s', async (error, answer) => {
  const store = await linked();
  sdk.purchasePackage.mockRejectedValue(error);
  expect(await store.buy()).toEqual(answer);
});
test('Apple says it is bought already: it is restored', async () => {
  const store = await linked();
  sdk.purchasePackage.mockRejectedValue(fails(CODE.PRODUCT_ALREADY_PURCHASED_ERROR));
  sdk.restorePurchases.mockResolvedValue(info({ periodType: 'NORMAL' }) as never);
  sdk.getCustomerInfo.mockResolvedValue(info({ periodType: 'NORMAL' }) as never);
  expect(await store.buy()).toEqual({ kind: 'bought', trial: false });
});
test('restore, move and status', async () => {
  const store = await linked();
  sdk.restorePurchases.mockResolvedValueOnce(info({}) as never).mockResolvedValueOnce(info(null) as never).mockRejectedValueOnce(fails(CODE.NETWORK_ERROR));
  expect(await store.restore()).toEqual({ kind: 'restored' });
  expect(await store.restore()).toEqual({ kind: 'nothing' });
  expect(await store.restore()).toEqual({ kind: 'failed', reason: 'offline' });
  await store.move();
  expect(sdk.syncPurchases).toHaveBeenCalledTimes(1);
  sdk.getCustomerInfo.mockResolvedValue(info({ willRenew: false }) as never);
  expect(await store.status()).toEqual({ pro: true, trial: true, willRenew: false });
});
// paywall-android (Hamid, 2026-12-21: "turn it on for android") replaced "the Android app is built without the SDK".
test('the web file has no store and no SDK; the Android app is built with the SDK', () => {
  expect(jest.requireActual<{ expo?: { autolinking?: unknown } }>('../package.json').expo?.autolinking).toBeUndefined();
  const { readFileSync } = jest.requireActual<typeof import('fs')>('fs');
  expect(readFileSync(`${__dirname}/../src/paywall/revenuecat.ts`, 'utf8')).not.toMatch(/from 'react-native-purchases'/);
  expect(readFileSync(`${__dirname}/../src/paywall/revenuecat.android.ts`, 'utf8')).toMatch(/revenuecat-native/);
  expect(none).toHaveProperty('realStore', null);
});
