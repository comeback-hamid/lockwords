# Tasks: Practice minutes

Two PRs, in this order (AGENTS.md "New server code"). The app PR starts after the server PR is merged and live.
Group 2 has more than 10 tasks: split it into two app PRs, **2A** (tasks 2.1 to 2.4: onboarding, Profile, plan box, reminder text) and **2B** (tasks 2.5 to 2.13: the practice screen). 2A can ship alone: it only changes words a day to minutes. 2B needs 2A and the `WordPlant` PR (PR B) of `b20-garden-animations`.

## 1. Server (PR 1, alone, first)

- [x] 1.1 Tests first: server tests for every scenario in `specs/onboarding/server` and `specs/review/server` (practice time up and down and cut, goal reached, streak by goal days with old days and old apps, summary fields, daily minutes save, read, change, 400 and 404, words a day unchanged, plan field, new-word numbers unchanged). Run them, see them fail.
- [x] 1.2 Migration: `profiles.daily_minutes` (int, null = 4), `review_days.active_seconds` (int, null), `review_days.goal_met_at` (timestamptz, null). Verify with `npm run db:migrate -w @lockwords/server` on a fresh dev database.
- [x] 1.3 Profile: `dailyMinutes` in the onboarding profile body (`onboarding/profile.ts`, `db/profiles.ts`), in `GET /v1/profile`, and `PUT /v1/profile/daily-minutes` (`profile/routes.ts`, `profile/store.ts`). Verify with the 1.1 tests.
- [x] 1.4 `POST /v1/review/practice-time` (`routes/review.ts`, `review/store.ts`): keep the larger total, cut a too-fast rise, set `goal_met_at`. Verify with the 1.1 tests.
- [x] 1.5 Streak by goal days: the history's days follow the rule (`review/store.ts` history, `review/summary.ts` `streakDays`); the summary, the practice-time answer and Kai's streak opener (`kai/tab.ts`) all use it. Verify with the 1.1 tests and the existing Kai tab tests.
- [x] 1.6 Summary fields `goalMinutes`, `practiceSeconds`, `goalReached`; plan field `dailyMinutes` (`plan/routes.ts`); Kai's onboarding prompt says the minutes (`kai/onboarding.ts`); up to 2 `more` words per reminder day with no repeats in 7 days (`notifications/words.ts`, `routes/notifications.ts`). Verify with the 1.1 tests (add the `specs/notifications/server` scenarios to 1.1).
  - Not done: the plan field `dailyMinutes` in `GET /v1/plan` (`plan/routes.ts`), because `src/plan` belongs to the level-fit session building at the same time. The app can read `dailyMinutes` from `GET /v1/profile` until a later small PR adds it.
  - Note: the migration also adds `review_days.practice_at` (when the last practice time came), for the too-fast rise cut.
- [x] 1.7 `npm run openapi`, all server tests, typecheck, lint. Short written result: the requests and answers from the local server.
- [ ] 1.8 `docs/v2/contract.md` (the route and fields; done in #360). Merge after one yes; check one request on the live server.

## 2. Mobile (PR 2A, then PR 2B)

PR 2A: minutes everywhere outside the practice screen
- [x] 2.1 Tests first: component and unit tests for `specs/onboarding/mobile`, `specs/profile/mobile` and the reminder text in `specs/notifications/mobile`. Run them, see them fail.
- [x] 2.2 Onboarding: the three minimum pages (4 with a quiet no, 3 with a quiet no, 2 with only yes; same picture) replace `words-a-day.tsx` (`src/onboarding/flow.ts`, `store.ts`, `profileBody` sends `dailyMinutes`); the plan box shows minutes (`src/components/chat/plan-box.tsx`). `npm run api:gen` first. Verify with 2.1 tests.
- [x] 2.3 Profile: "4 min a day" in You, the "Practice time" row (2, 3, 4) with `saveDailyMinutes`; the "Words a day" row goes (`src/app/profile.tsx`, `src/api/client.ts`). The five rotating reminder templates and `reminderTemplate(day, wordCount)` (`src/notifications/rules.ts`, `sync.ts`), made again when the minutes change. Analytics `practice_minutes_set`, `daily_minutes`. Verify with 2.1 tests.
- [x] 2.4 All i18n keys in `en.json`, `npm run i18n:translate`; old `wordsADay` keys removed. Jest, typecheck, lint; the onboarding Maestro subflow `finish-onboarding.yaml` picks "Yes" and passes alone. Built only after the server PR is live.
  Not done: the Maestro run. The onboarding subflows and flows are updated to the new order and the minutes pages, but not run (no simulator in this wave, coordinator's rule); they run in 2.13.
  Not done: the picture of the minutes pages is Kai's greeting pose, a stand-in until guide 2.2 has it ("Missing from 2.2").

PR 2B: the practice screen
- [x] 2.5 Tests first: unit tests for the clock (`src/practice/clock.ts`: gaps up to 20 s, background, other tab, 04:00), the session (kept and restored, sent totals, larger of phone and server), and component tests for every scenario in `specs/review/mobile` and the rest of `specs/notifications/mobile`. Run them, see them fail.
- [x] 2.6 The clock and its sending: `src/practice/clock.ts`, `src/practice/session.ts`, the top row (circle and `m:ss`, no progress bar) in `src/review/round-top.tsx`. Verify with 2.5 tests.
- [x] 2.7 One stream, no rounds: remove `cutRound`, `ROUND_MIN`, `opensAlone` and the round card from `src/review/rounds.ts`, `round-store.ts`, `round-card.tsx`, `src/app/(tabs)/review.tsx`, `src/app/review/round.tsx`; next answer asked with 3 items left; "Kai is making your next words" stops the clock; time up mid-card. Verify with 2.5 tests.
- [x] 2.8 End cards: celebration (Kai `celebrate`, and the Day 1 card on the first goal), planted list, watered list, each word with a 2.2 `WordPlant` and its `gardenEvent`; no PR #358 moves; the session log keeps word and stages (`src/review/round-end.ts`, `streak.ts`, `day-one-card.tsx`, new `src/practice/end-cards.tsx`). Verify with 2.5 tests.
- [x] 2.9 The practice more page (Kai `cheer`) and the done page (Kai `goodnight`, 2.2 `WordPlant`s over the numbers); kept across restarts (`round-keeper.ts`). Verify with 2.5 tests.
- [x] 2.10 Move the round-end parts: Kai's message, widget card, rate prompt (`src/rate/rule.ts` and `ask.ts`: goal days), reminder ask over the more page and "goal reached today" (`src/notifications/rules.ts`, `reminder-ask.tsx`, `sync.ts`), the first session in onboarding (`src/review/first-round.ts`). Analytics: `practice_goal_reached`, `practice_more_tapped`, `practice_stopped_today`; `round_finished` goes (`src/analytics/watch.ts`). Verify with 2.5 tests.
  - Kept the name `roundDone` in `src/rate/rule.ts` (now called on a reached goal) so the rate tests did not change; "3 review days" are 3 goal days.
- [x] 2.11 i18n keys and `npm run i18n:translate`; Jest, typecheck, lint. List every replaced test under `Tests replaced:` in the PR.
- [x] 2.12 Maestro: update the round subflows (`play-round`, `next-round`, `first-round`, `leave-day-one`) and add `e2e/flows/practice-minutes.yaml` (one area tag: `review`) with `EXPO_PUBLIC_PRACTICE_MINUTE_SECONDS`, recording `e2e/videos/b20-practice-minutes.mp4`. Only this flow runs before Hamid's first yes.
  - Not done: the flows were written but not run (no simulator or Maestro in this wave, the coordinator's rule). No video `e2e/videos/b20-practice-minutes.mp4`. The other flows that tapped the round card now tap through the end cards (`subflows/end-cards.yaml`); their head comments still speak of rounds.
- [ ] 2.13 Full tests after Hamid's first yes: Maestro areas review and onboarding on iOS (Android and web per `docs/v2/README.md`), verifier agent (`/opsx:verify`, `/code-review`).
  - Not done: full tests come after Hamid's first yes on the integrated build (docs/v2/README.md).

## 3. Docs (in PR 2B)

- [x] 3.1 `docs/product.md` sections listed in design.md ("Docs the build must change"), `docs/screens.md`, `docs/events.md`, `docs/roadmap.md`. Verify the pre-commit hook rebuilt `docs/product.html` and `docs/roadmap.html`.
- [ ] 3.2 Figma V3: the "Missing from 2.2" pictures from Hamid (design.md) replace their stand-ins when he sends them; frames for the clock row, the three end cards, the more page, the done page, the two onboarding pages and the Profile row (with a design session or Hamid).
  - Not done: no Figma frames yet for the clock row, the end cards, the more page and the done page; the "Missing from 2.2" pictures wait for Hamid. The app uses the stand-ins listed in design.md.

## Workflow follow-up

- Hamid approves this spec before any code.
- Archive the change as the last commit of PR 2B, after Hamid's second yes.
