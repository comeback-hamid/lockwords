import Purchases, { INTRO_ELIGIBILITY_STATUS, PURCHASES_ERROR_CODE, type CustomerInfo, type PurchasesPackage, type PurchasesStoreProduct } from 'react-native-purchases';

import { ENTITLEMENT, REVENUECAT_IOS_KEY, YEARLY } from '@/config/purchases';

import type { BuyResult, FailReason, Offer, Store } from './store-types';

// The iPhone's store: RevenueCat over the App Store. The learner's id at RevenueCat is our own user id, so the server
// can ask RevenueCat about the same learner (apps/server/src/access/revenuecat.ts).
const DAYS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 };

// The free days of a product, or null when its offer is not free.
export function freeDays(product: Pick<PurchasesStoreProduct, 'introPrice'>): number | null {
  const intro = product.introPrice;
  if (!intro || intro.price !== 0) return null;
  const days = (DAYS[intro.periodUnit] ?? 0) * intro.periodNumberOfUnits * Math.max(1, intro.cycles);
  return days > 0 ? days : null;
}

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

function createRevenueCat(): Store {
  let linked: string | null = null;
  let linking: Promise<void> = Promise.resolve();
  const yearly = async (): Promise<PurchasesPackage> => {
    await linking;
    if (!linked) throw Object.assign(new Error('no learner yet'), { code: PURCHASES_ERROR_CODE.NETWORK_ERROR });
    const now = (await Purchases.getOfferings()).current;
    const found = now?.annual ?? now?.availablePackages.find((p) => p.product.identifier === YEARLY);
    if (!found) throw Object.assign(new Error('no yearly plan in the offering'), { code: PURCHASES_ERROR_CODE.CONFIGURATION_ERROR });
    return found;
  };
  const store: Store = {
    link(userId) {
      linking = linking
        .catch(() => {})
        .then(async () => {
          if (linked === userId) return;
          if (linked === null) Purchases.configure({ apiKey: REVENUECAT_IOS_KEY, appUserID: userId });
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

export const realStore: Store | null = REVENUECAT_IOS_KEY ? createRevenueCat() : null;
export const createStoreForTests = createRevenueCat;
