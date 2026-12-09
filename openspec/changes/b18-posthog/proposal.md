## Why
Hamid (2026-12-09, item 119): "PostHog: track events at every important place (onboarding steps, plan made, swipes, rounds, practice answers, Kai opened / message sent, decks added, widget set up, notifications, review prompt, errors)." He will ask questions about them later through the PostHog MCP.

Today the app sends nothing. We cannot see where people stop in onboarding, whether they come back the next day, or how often a word is Too easy. `docs/product.md` listed PostHog as "which and how: (open)". This change decides it.

Epic: 9 Launch prep (`docs/roadmap.md`).

## What Changes
- **One analytics module in the app** (`apps/mobile/src/analytics/`): `track(event, props)`, `identify(userId)`, `setPerson(props)`, `reset()`. Event names are typed: a call site cannot invent a name.
- **Events from the few places everything passes through**, not from every screen: the api client (swipes, practice answers, rounds, Kai, decks, the plan, the profile, the widget, server errors), one listener on the route in the root layout (screens), and a few stores (onboarding steps, the end of a round, the first round, the sounds switch). A global handler sends JS errors.
- **On only for real use.** On in a release build that talks to the cloud server. Off in Jest, in a dev build, and on a local server (Maestro, the browser tests).
- **Private.** The person is the Supabase guest id. Never sent: what the learner typed, their name, sentences, Kai's lines, tokens, the text of a word. Words and decks go as ids. Delete account starts a new person.
- **`docs/events.md`** is the full list, with a "How to query" part for Hamid.
- Names for notifications and the review prompt are fixed now; the code that fires them comes with those features.

Out of scope: events sent by the server (listed as a follow-up in `docs/events.md`), paywall events, session replay, feature flags, surveys, Sentry (`sentry-and-ai-error-logs`).

## Analytics events
The full list is `docs/events.md`. 56 names in `src/analytics/events.ts`, 5 of them fired later by other work.

## Figma
None. No screen changes. No new text. Easy mode and other languages: nothing.

## Capabilities
### New Capabilities
- `analytics/mobile`: the app sends typed events to PostHog without personal data, only in real use, and never breaks because of it.
### Modified Capabilities
None.

## Impact
- App: new `src/analytics/` (5 files) and `src/config/analytics.ts`; `src/api/client.ts` (an optional `analytics` option and one line per call); `src/auth/boot.ts`, `src/profile/delete-account.ts`, `src/app/_layout.tsx`, `src/review/intro.ts`, `src/review/first-round.ts`, `src/feel/setting.ts`, `src/app/onboarding/intro.tsx` (one line each); `jest.setup.tsx` (the PostHog package is replaced in tests).
- Packages: `posthog-react-native` (JavaScript only: the queue, batching and retries) and `expo-application` (native: the app's version and build number). **Needs a new native build** (build 18).
- The PostHog project key is in `src/config/analytics.ts`. It is public by design (it ships in every app and can only send events), like the Supabase publishable key. A release build needs no setting.
- Server: nothing.
- `docs/events.md`, `docs/product.md` (section 8 and the open list), `docs/roadmap.md`, `apps/mobile/CLAUDE.md`.
- To do by Hamid before the App Store release: the App Store privacy answers must say the app collects usage data and an id for analytics.
