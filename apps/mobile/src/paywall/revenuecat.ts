import type { Store } from './store-types';

// The web: nothing is sold there, so no store ("coming soon"). This file must not import `react-native-purchases`,
// which has no browser version. The phones have revenuecat.ios.ts and revenuecat.android.ts.
export const realStore: Store | null = null;
