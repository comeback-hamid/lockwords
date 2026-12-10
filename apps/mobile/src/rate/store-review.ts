// The phone's own rating prompt (Apple's StoreKit review prompt, Google's In-App Review). The web app has none:
// store-review.web.ts stands in and does nothing.
export { hasAction, isAvailableAsync, requestReview } from 'expo-store-review';
