// Where the app's crash reports go (Sentry). See src/monitoring/ and openspec/changes/sentry-and-ai-error-logs.
// A Sentry key ("DSN") is public by design: it ships inside every copy of the app and can only send reports, never read
// them. It lives here, like the PostHog key in ./analytics.ts, so a release build needs no setting.
// Empty = the app sends nothing. Hamid creates the Sentry project; then the key is written here (task 3.1).
// `EXPO_PUBLIC_SENTRY_DSN` can give another key for one build.
export const SENTRY = {
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
} as const;
