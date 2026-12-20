# Proposal

## Why
The server catches AI failures without a word (a deck, a Use it check or a Kai reply just falls back), and nothing reports errors from the server or the app. In production we would not know what breaks. Hamid asked for Sentry (2026-12-02).

## What Changes
- Server: every AI failure that is caught today is also logged as one plain line (task, model, reason, time) and sent to Sentry when it is on.
- Server and iPhone app: Sentry reports crashes and unhandled errors. It is **off** when no key is set, so the code can merge before Hamid has an account.
- No learner text, email, token or word is ever sent.
- Epic: 9 Launch prep (monitoring).

## Out of scope
Langfuse (change `langfuse-tracing`), evals (change `ai-evals`), alerts and dashboards, Android and web (they wait for Hamid's word), source maps upload.

## Analytics events
None.

## Figma
None. No screen changes. Easy mode and other languages: nothing.

## Capabilities

### New Capabilities
- `monitoring/server`: AI failures and server errors are logged and reported without personal data.
- `monitoring/mobile`: the iPhone app reports crashes without personal data, and is silent without a key.

### Modified Capabilities

## Impact
`apps/server/src/llm/*` (the silent catches), `apps/server/src/app.ts`, a new `apps/server/src/monitoring.ts`; `apps/mobile` root layout and a native package (needs a new dev build); `SENTRY_DSN` (server, a GitHub secret) and the app's key in `apps/mobile/src/config/monitoring.ts` (public by design, like the PostHog key; `EXPO_PUBLIC_SENTRY_DSN` can override it for one build). Hamid creates the Sentry projects and gives the two keys.
