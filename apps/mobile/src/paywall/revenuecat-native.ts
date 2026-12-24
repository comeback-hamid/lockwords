import Purchases, { INTRO_ELIGIBILITY_STATUS, PURCHASES_ERROR_CODE, type CustomerInfo, type PurchasesPackage, type PurchasesStoreProduct } from 'react-native-purchases';

import { Platform } from 'react-native';

import { ENTITLEMENT, REVENUECAT_ANDROID_KEY, REVENUECAT_IOS_KEY, YEARLY } from '@/config/purchases';

import type { BuyResult, FailReason, Offer, Store } from './store-types';

// The phones' store: RevenueCat over the App Store (iPhone) and Google Play (Android, paywall-android). The learner's id
// at RevenueCat is our own user id, so the server can ask RevenueCat about the same learner
// (apps/server/src/access/revenuecat.ts). revenuecat.ios.ts and revenuecat.android.ts bring this file in; the web has
// revenuecat.ts, with no store.
const DAYS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 };

// The free days of a product, or null when its offer is not free. Apple: the intro price at 0. Google: the free phase
// of the plan's default offer (Google only puts offers there that this learner may still have).
export function freeDays(product: Pick<PurchasesStoreProduct, 'introPrice'> & { defaultOption?: PurchasesStoreProduct['defaultOption'] }): number | null {
  const intro = product.introPrice;
  if (intro) {
    if (intro.price !== 0) return null;
    const days = (DAYS[intro.periodUnit] ?? 0) * intro.periodNumberOfUnits * Math.max(1, intro.cycles);
    return days > 0 ? days : null;
  }
  const free = product.defaultOption?.freePhase;
  if (!free?.billingPeriod) return null;
  const days = (DAYS[free.billingPeriod.unit] ?? 0) * free.billingPeriod.value * Math.max(1, free.billingCycleCount ?? 1);
  return days > 0 ? days : null;
}

type Os = typeof Platform.OS;
// The RevenueCat key of this phone ("appl_…" or "goog_…"); none on the web, so nothing can be sold there.
export function storeKey(os: Os, keys = { ios: REVENUECAT_IOS_KEY, android: REVENUECAT_ANDROID_KEY }): string {
  return os === 'ios' ? keys.ios : os === 'android' ? keys.android : '';
}
// Google names a plan "product:base plan" (lockwords_pro_yearly:yearly); Apple only the product.
const isYearly = (id: string) => id.split(':')[0] === YEARLY;

function reasonOf(e: unknown): FailReason {
  const code = (e as { code?: unknown } | null)?.code;
  const c = PURCHASES_ERROR_CODE;
  if (code === c.NETWORK_ERROR || code === c.OFFLINE_CONNECTION_ERROR) return 'offline';
  if (code === c.PURCHASE_NOT_ALLOWED_ERROR) return 'not_allowed';
  if (code === c.STORE_PROBLEM_ERROR) return 'store';
  if (code === c.CONFIGURATION_ERROR || code === c.PRODUCT_NOT_AVAILABLE_FOR_PURCHASE_ERROR) return 'not_ready';
  return 'other';
}
const closed = (e: unknown) => (e as { userCancelled?: unknown } | null)?.userCancelled === true || (e as { code?: unknown } | null)?.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR;
const proOf = (info: CustomerInfo) => info.entitlements.active[ENTITLEMENT];

function createRevenueCat({ os = Platform.OS, apiKey = storeKey(Platform.OS) }: { os?: Os; apiKey?: string } = {}): Store {
  let linked: string | null = null;
  let linking: Promise<void> = Promise.resolve();
  const yearly = async (): Promise<PurchasesPackage> => {
    await linking;
    if (!linked) throw Object.assign(new Error('no learner yet'), { code: PURCHASES_ERROR_CODE.NETWORK_ERROR });
    const now = (await Purchases.getOfferings()).current;
    const found = now?.annual ?? now?.availablePackages.find((p) => isYearly(p.product.identifier));
    if (!found) throw Object.assign(new Error('no yearly plan in the offering'), { code: PURCHASES_ERROR_CODE.CONFIGURATION_ERROR });
    return found;
  };
  const store: Store = {
    link(userId) {
      linking = linking
        .catch(() => {})
        .then(async () => {
          if (linked === userId) return;
          if (linked === null) Purchases.configure({ apiKey, appUserID: userId });
          else await Purchases.logIn(userId);
          linked = userId;
          // RevenueCat's own PostHog events (a renewal, a cancel) go to the same person as the app's (docs/events.md).
          void Purchases.setAttributes({ $posthogUserId: userId }).catch(() => {});
        });
      return linking;
    },
    async offer(): Promise<Offer> {
      const { product } = await yearly();
      const days = freeDays(product);
      if (os === 'android') return { productId: product.identifier, price: product.priceString, weekPrice: product.pricePerWeekString ?? null, trialDays: days, amount: product.price, currency: product.currencyCode };
      // Only a clear "yes" promises a free week: Apple gives it once per Apple account.
      const may = days === null ? null : (await Purchases.checkTrialOrIntroductoryPriceEligibility([product.identifier]))[product.identifier]?.status;
      const eligible = may === INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE;
      return { productId: product.identifier, price: product.priceString, weekPrice: product.pricePerWeekString ?? null, trialDays: eligible ? days : null, amount: product.price, currency: product.currencyCode };
    },
    async buy(): Promise<BuyResult> {
      try {
        const { customerInfo } = await Purchases.purchasePackage(await yearly());
        const pro = proOf(customerInfo);
        return pro ? { kind: 'bought', trial: pro.periodType === 'TRIAL' } : { kind: 'failed', reason: 'not_ready' };
      } catch (e) {
        if (closed(e)) return { kind: 'cancelled' };
        const code = (e as { code?: unknown } | null)?.code;
        if (code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return { kind: 'waiting' }; // a parent has to say yes
        if (code === PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR) {
          const back = await store.restore();
          if (back.kind === 'restored') return { kind: 'bought', trial: (await store.status()).trial };
        }
        return { kind: 'failed', reason: reasonOf(e) };
      }
    },
    async restore() {
      try {
        await linking;
        if (!linked) return { kind: 'failed', reason: 'offline' };
        return proOf(await Purchases.restorePurchases()) ? { kind: 'restored' } : { kind: 'nothing' };
      } catch (e) {
        return closed(e) ? { kind: 'cancelled' } : { kind: 'failed', reason: reasonOf(e) };
      }
    },
    async move() {
      await linking;
      if (linked) await Purchases.syncPurchases();
    },
    async status() {
      await linking;
      if (!linked) throw new Error('no learner yet');
      const pro = proOf(await Purchases.getCustomerInfo());
      return { pro: !!pro, trial: pro?.periodType === 'TRIAL', willRenew: pro?.willRenew ?? false };
    },
  };
  return store;
}

export const realStore: Store | null = storeKey(Platform.OS) ? createRevenueCat() : null;
export const createStoreForTests = createRevenueCat;
