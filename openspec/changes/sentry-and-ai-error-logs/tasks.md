# Tasks

## 1. Server
- [x] 1.1 Tests first: a failed AI call writes one line with task, model, reason and no prompt text; nothing is sent with no `SENTRY_DSN`. Run them and see them fail.
- [x] 1.2 Add `src/monitoring.ts` (`reportAiFailure`, Sentry start when the key is set, text and email scrubbing) and use it in each silent catch in `src/llm/` (done instead by wrapping every AI maker in `src/index.ts`, so V2's makers are covered too, plus the failed background jobs of `src/log.ts`). Verify: the tests pass and `npm test` in `apps/server` is green.
- [x] 1.3 Add the error handler in `src/app.ts` for unhandled route errors. Verify: a test route that throws is reported and the body of the request is not.
- [x] 1.4 Name the new env var in `.do/app.yaml` (no value) and `docs/architecture.md`. Verify: `openspec validate --all --strict` and CI are green.

## 2. Mobile (after the server part is merged)
- [x] 2.1 Tests first: the app starts with no key and does not call Sentry; a report is cleaned of text. See them fail. (`__tests__/monitoring.test.ts`, 11 tests; they found that the error text itself can hold a word, so it is dropped.)
- [x] 2.2 Add `@sentry/react-native` with `npx expo install`, start it in the root layout only when the key is set, scrub reports. Verify: unit tests, typecheck and lint pass; a new dev build starts on the simulator. (`src/monitoring/`, `src/config/monitoring.ts`; the screen tag is set where the `screen` event is sent. No Expo config plug-in: it uploads source maps and needs an auth token.)
- [ ] 2.3 Not done: a Maestro flow with a video. Nothing changes on screen, so there is nothing to record; video 1 is a test report that shows in Sentry once Hamid gives the key.

- Not done: source maps. Without them a crash stack shows the bundle's lines, not our files. It needs the `@sentry/react-native` Expo plug-in and a Sentry auth token (task 3.1).
- Not done: Android and web reports (they wait for Hamid's word).

## 3. Rollout
- [ ] 3.1 Not done: the Sentry projects and keys. Hamid creates them and puts the keys in `~/.config/lockwords/secrets.env`; then we set them on the server and in the iPhone build.
- [ ] 3.2 After the keys: send one test error from the server and one from the iPhone build and see both in Sentry. Then update `docs/roadmap.md`.
