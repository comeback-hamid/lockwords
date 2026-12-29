// Buying (openspec paywall-v3; docs/paywall.md). Public values: they ship inside every copy of the app.
// RevenueCat's public iPhone key ("appl_…"): it can only act as the app. The secret key lives on the server only.
// The build scripts take it from ~/.config/lockwords/secrets.env (REVENUECAT_IOS_PUBLIC_KEY) and stop without it.
// Empty = the app cannot sell: every "Try Pro" shows "Lockwords Pro is coming soon".
export const REVENUECAT_IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '';
// Google Play's key ("goog_…", paywall-android): REVENUECAT_ANDROID_PUBLIC_KEY in the same file. Empty = Android cannot sell.
export const REVENUECAT_ANDROID_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? '';
export const ENTITLEMENT = 'pro'; // RevenueCat's name for what the year gives
export const YEARLY = 'lockwords_pro_yearly'; // the product, in both stores (Google adds its base plan: ":yearly")
// The three testimonials show to everyone: Hamid said he has each person's consent (2026-12-15; docs/paywall.md).
// false = only in development and on the `preview` channel, and an App Store build does not carry the photos.
export const TESTIMONIALS_APPROVED = true;
