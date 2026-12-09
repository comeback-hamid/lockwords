// Where the app's analytics go (PostHog, the EU cloud). See src/analytics/ and docs/events.md.
// The project key is public by design: it ships inside every copy of the app and can only send events, never read them.
// It lives here, like the Supabase publishable key in ./backend.ts, so a release build needs no setting.
// The personal PostHog key (it can read the data) is a secret: it stays on Hamid's Mac and is never written here.
export const POSTHOG = {
  key: 'phc_sXKcyRoHNJDVUHsn95xDGN8JLeFY3DkWHvAJ57tLdCRE', // gitleaks:allow (a project key is public, not a secret)
  host: 'https://eu.i.posthog.com',
} as const;
