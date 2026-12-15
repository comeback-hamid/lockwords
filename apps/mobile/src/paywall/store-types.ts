// What the paywall needs from a store. Three stores fit it: RevenueCat (revenuecat.ios.ts), a pretend one for tests
// and development (fake-store.ts), and none (Android and the web until they have products).

// The yearly plan. Every price is the store's own text, in the learner's money; none is ever written in our texts.
// `amount` and `currency` are for analytics only.
// `trialDays`: the free days this learner gets. null = none: no offer, or this Apple account had its free week.
export type Offer = { productId: string; price: string; weekPrice: string | null; trialDays: number | null; amount: number; currency: string };
export type FailReason = 'offline' | 'not_allowed' | 'store' | 'not_ready' | 'other';
export type BuyResult = { kind: 'bought'; trial: boolean } | { kind: 'cancelled' } | { kind: 'waiting' } | { kind: 'failed'; reason: FailReason };
export type RestoreResult = { kind: 'restored' } | { kind: 'nothing' } | { kind: 'cancelled' } | { kind: 'failed'; reason: FailReason };
export type Status = { pro: boolean; trial: boolean; willRenew: boolean };

export type Store = {
  /** The learner is our user `userId`. Called before anything else, and again when another learner comes. */
  link(userId: string): Promise<void>;
  offer(): Promise<Offer>; // throws when the store cannot be reached
  buy(): Promise<BuyResult>;
  restore(): Promise<RestoreResult>;
  /** What this Apple account already paid for goes to the linked learner, without a question. */
  move(): Promise<void>;
  status(): Promise<Status>;
};
