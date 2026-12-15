// Buying (openspec paywall-v3; docs/paywall.md). Public values: they ship inside every copy of the app.
// RevenueCat's public iPhone key ("appl_…"): it can only act as the app. The secret key lives on the server only.
// The build scripts take it from ~/.config/lockwords/secrets.env (REVENUECAT_IOS_PUBLIC_KEY) and stop without it.
// Empty = the app cannot sell: every "Try Pro" shows "Lockwords Pro is coming soon".
export const REVENUECAT_IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '';
export const ENTITLEMENT = 'pro'; // RevenueCat's name for what the year gives
export const YEARLY = 'lockwords_pro_yearly'; // the App Store product
export const TERMS_URL = 'https://lockwords.io/terms/';
export const PRIVACY_URL = 'https://lockwords.io/privacy/';
// The three testimonials need each person's written OK before real users see them (openspec paywall-v3). Until then
// they show in development and preview builds only; a build of the `production` channel leaves the row out.
export const TESTIMONIALS_APPROVED = false;
