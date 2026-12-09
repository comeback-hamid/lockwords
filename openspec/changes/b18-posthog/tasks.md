## 1. The module
- [x] 1.1 Tests first: `__tests__/analytics.test.ts` (off with no client, a client that throws, forbidden fields, ids out of routes, identify once, person properties, reset, when it is on). Run them, see them fail.
- [x] 1.2 `src/analytics/events.ts` (the typed names), `clean.ts` (the guard), `index.ts` (`track`, `identify`, `setPerson`, `reset`, `analyticsOn`).
- [x] 1.3 `npx expo install posthog-react-native expo-application`; `src/analytics/start.ts` (the real client, release builds on the cloud only); `src/config/analytics.ts` (the public project key and the host); the package is replaced in `jest.setup.tsx`.

## 2. Events from server calls
- [x] 2.1 Tests first: `__tests__/analytics-api.test.ts` (each call sends its event to a fake; a refused call sends `server_error`; no text of the learner goes out). Run them, see them fail.
- [x] 2.2 `src/api/client.ts`: the optional `analytics` option and the events; `src/auth/boot.ts` gives the real tracker.

## 3. Screens and phone-side moments
- [x] 3.1 Tests first: `__tests__/analytics-watch.test.tsx`, `__tests__/analytics-moments.test.tsx` (screens, onboarding steps, the round card, the first round, the sounds switch, the intro cards, the app state, JS errors). Run them, see them fail.
- [x] 3.2 `src/analytics/watch.ts`; one line each in the root layout, `review/intro.ts`, `review/first-round.ts`, `feel/setting.ts`, `app/onboarding/intro.tsx`.
- [x] 3.3 `identify` after sign-in (`auth/boot.ts`), `reset` on Delete account (`profile/delete-account.ts`).

## 4. Docs
- [x] 4.1 `docs/events.md`: the full list and "How to query".
- [x] 4.2 `docs/product.md` (PostHog is decided), `docs/roadmap.md`, `apps/mobile/CLAUDE.md`.

## 5. Checks
- [x] 5.1 Jest, typecheck, lint in `apps/mobile`; the web build (`npx expo export -p web`); `npm run audit`.
- [x] 5.2 One real test event (`test_event_from_setup`) from a local script, to check the key and the host.
- Not done: a look on the simulator and a release build, the lead does both (the overnight rules). Analytics is off in a dev build, so the first real events come from build 18.
- Not done: notification and review prompt events, they are fired by the work that builds those features (the names are in `events.ts`).
- Not done: server events, listed in `docs/events.md` as a follow-up.
