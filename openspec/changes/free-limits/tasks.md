# Tasks: Free limits

Two PRs into `v2`: the server first (old apps keep working), then the app. Nothing is built before Hamid's yes on this plan.

## 1. Server (PR 1, `feature/free-limits-server`)
- [x] 1.1 Tests first (Vitest): the plan order (test flag, RevenueCat, free), the switch `off` · `test` · `on`, the platform list, the number from `FREE_PRACTICE_MINUTES`, session minutes (2 + 2 allowed, 3 + 2 refused, first always allowed, Pro unlimited, new day at 04:00), `sessionMinutes` in the summary, `401`. Run them, see them fail.
- [x] 1.2 Table `learner_access` and the column `review_days.session_minutes` (one migration). Delete account removes the row.
- [x] 1.3 `src/access/` (pure rule + store with `setStoreAccess` for the paywall change), `GET /v1/access`, `POST /v1/access/refresh` (reads the row again; RevenueCat later).
- [x] 1.4 `POST /v1/review/practice-session`, `sessionMinutes` in the summary. Every new field optional.
- [x] 1.5 Script `npm run access:set -- free|pro|clear <userId> …` (user ids; Not done: by email, the server has no emails, find the id in Supabase). Settings in `.do/app.yaml` (`FREE_LIMITS=off`).
- [x] 1.6 `npm run openapi`, `npm run api:gen`; `docs/architecture.md` routes. Written result (request and answer from the local server) in the PR.

## 2. Mobile (PR 2, `feature/free-limits-app`, after PR 1 is merged and deployed)
- [x] 2.1 Tests first (Jest + RNTL): access read and kept offline, the more page with 2 left (one button, no chips, link), out-of-minutes page (3 first, 2 + 2), the Practice button and done page, buy → chips back, close → page stays, offline session counting, the events. Run them, see them fail.
- [x] 2.2 `src/access/` (`useAccess`, `refreshAccess`, kept under `lockwords.access` in `SECURE_KEYS`) and `src/paywall/open.ts` stand-in (replaced by the paywall change).
- [x] 2.3 Practice: `usedMinutes` in the practice state, the session call, the more page (F1, F2), the done page (F3), the Practice buttons.
- [ ] 2.4 (events and notes done; Not done: the translations, `npm run i18n:translate` stops: the Anthropic API key has no credit left, 2026-12-14; blocked on Hamid) Texts through `t()`, `npm run i18n:translate`, notes in `scripts/i18n/notes.json`, `docs/app-texts.csv`. Events in `events.ts`, `docs/events.md` and a Jest test.
- [ ] 2.5 (Not done: no simulator is mine to use in this session; the Jest tests cover the flow) Maestro flow `e2e/flows/free-limits.yaml` (area tag `free-limits`, a learner flagged `free`, a short minute) that records `e2e/videos/free-limits.mp4`.

## 3. Docs
- [x] 3.1 `docs/product.md` 9 and the "everything is free" lines: the new rule (this plan PR).
- [x] 3.2 `docs/roadmap.md`: `free-limits` planned (this plan PR).
- [x] 3.3 `apps/mobile/CLAUDE.md` and `apps/server/CLAUDE.md`: where access lives (PR 1 and 2).

## 4. Rollout
- [ ] 4.1 Lead: deploy PR 1. Flag the people on Hamid's email list `pro` when login exists; flag one test account `free`; set `FREE_LIMITS=test`.
- [ ] 4.2 Over-the-air update or TestFlight build with PR 2 (no native build needed). Hamid tests free and Pro on his iPhone.
- [ ] 4.3 Full tests after Hamid's first yes (AGENTS.md).
- [ ] 4.4 `FREE_LIMITS=on` only after the paywall change is live and a real purchase worked on TestFlight.
- [ ] Not done in this change: any widget limit (Hamid, 2026-12-14: widget free for now; F4 to F7 parked); Android and web limits (iOS first, his words).
