import type { BuyResult, Offer, RestoreResult, Status, Store } from './store-types';

// A pretend store for tests and development: no money, no App Store. It can never run in a release build (store.ts).
// `EXPO_PUBLIC_FAKE_STORE` = `trial` (a new learner), `used` (the free week is used up) or `offline`.
type Plan = { offer?: Offer | Error; buy?: BuyResult; restore?: RestoreResult };
export const FAKE_OFFER: Offer = { productId: 'lockwords_pro_yearly', price: '$49.99', weekPrice: '$0.96', trialDays: 7, amount: 49.99, currency: 'USD' };

export function createFakeStore(plan: Plan = {}): Store & { linked: string[]; moved: number } {
  let status: Status = { pro: false, trial: false, willRenew: false };
  const fake = {
    linked: [] as string[],
    moved: 0,
    link: async (id: string) => void fake.linked.push(id),
    offer: async () => {
      const offer = plan.offer ?? FAKE_OFFER;
      if (offer instanceof Error) throw offer;
      return offer;
    },
    buy: async (): Promise<BuyResult> => {
      const trial = !(plan.offer instanceof Error) && (plan.offer ?? FAKE_OFFER).trialDays !== null;
      const result = plan.buy ?? { kind: 'bought', trial };
      if (result.kind === 'bought') status = { pro: true, trial: result.trial, willRenew: true };
      return result;
    },
    restore: async (): Promise<RestoreResult> => plan.restore ?? { kind: 'nothing' },
    move: async () => void (fake.moved += 1),
    status: async () => status,
  };
  return fake;
}

export function fakeFor(mode: string | undefined): Store | null {
  if (mode === 'trial') return createFakeStore();
  if (mode === 'used') return createFakeStore({ offer: { ...FAKE_OFFER, trialDays: null } });
  if (mode === 'offline') return createFakeStore({ offer: new Error('offline') });
  return null;
}
