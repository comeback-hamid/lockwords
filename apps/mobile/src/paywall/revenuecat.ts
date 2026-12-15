import type { Store } from './store-types';

// Android and the web: no products yet, so no store. This file must not import `react-native-purchases`: the Android
// app is built without it (package.json, `expo.autolinking.android.exclude`). The iPhone has revenuecat.ios.ts.
export const realStore: Store | null = null;
