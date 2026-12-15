import { fakeFor } from './fake-store';
import { realStore } from './revenuecat';
import type { Store } from './store-types';

// The store of this build: RevenueCat on an iPhone that has its key, the pretend store in a development build that
// asks for it, else none (`null`: the paywall does not open, "coming soon" shows instead).
const fake = __DEV__ ? fakeFor(process.env.EXPO_PUBLIC_FAKE_STORE) : null;
let store: Store | null = fake ?? realStore;

export const getStore = () => store;
export const canSell = () => store !== null;
export function setStoreForTests(next: Store | null) {
  store = next;
}
