## Why
Hamid, 2026-12-12: "Making your plan" after onboarding takes about 2 minutes. He wants it much shorter, and every word must still have its picture when the plan shows. He approved this plan: start making the plan in the background while the learner is still busy, and let Kai's chat answers only shape deck 1 and the deck order. Part 1 (#374) starts the first deck's pictures early. This is part 2.

## What Changes
- **A draft made early:** `POST /v1/plan/draft` answers at once (`202`) and starts a background job. The job makes the plan's skeleton from the saved profile alone (the same skeleton call and code check as today) and keeps it on the learner's `plans` row (`draft`, `draft_state`, `draft_key`, `draft_started_at`). It never creates decks. A second call does nothing while a draft is being made or a fresh one is there. A changed profile makes the draft stale.
- **The plan uses the draft:** when there is no template, `makePlan` takes a fresh draft as its base and tailors it with Kai's answers (deck 1 and the order), in place of the long skeleton call. A draft still being made is waited for (read about every second, up to about 90 s). A failed or stale draft, or a wait that ends, means the skeleton is made as today. The level check still judges the first three decks. The steps stay the same. The log line `timing: make-plan` says `draft` true or false.
- **The app:** the minutes page asks for the draft right after the profile is saved. It never waits and never shows an error. Older builds never call it and keep today's path.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `decks/server`: an early draft of the plan, and the plan made from it.
- `onboarding/mobile`: the minutes page asks for the draft.

## Impact
Server: `src/plan/draft.ts` (new), `make.ts`, `jobs.ts`, `routes.ts`, `src/db/plan.ts`, `src/db/schema.ts`, migration `0038_faster_plan_draft.sql`, `openapi.json`. App: `src/api/client.ts` (`draftPlan`), `src/app/onboarding/minutes.tsx`, `src/api/schema.ts`.
