## 1. Server
- [x] 1.1 Failing tests: `test/unit/plan-draft.test.ts`, `test/integration/plan-draft.test.ts`
- [x] 1.2 Migration `0038_faster_plan_draft.sql`: `plans.draft`, `draft_state`, `draft_key`, `draft_started_at` (add-only)
- [x] 1.3 `src/plan/draft.ts`: `draftKey`, `profileOnly`, `makeDraft`, `waitForDraft`; store methods `beginDraft`, `draft`, `saveDraft`; a row with only a draft is no plan
- [x] 1.4 `POST /v1/plan/draft` (createRoute, `openapi.json`); queue `plan-draft` and the inline runner
- [x] 1.5 `makePlan` uses a fresh draft and tailors it; waits for one being made; falls back to the skeleton; `draft` in the timing log

## 2. App
- [x] 2.1 Failing test: `__tests__/faster-plan-draft.test.tsx`
- [x] 2.2 `api.draftPlan()` (never throws), called fire-and-forget by `minutes.tsx` after `saveProfile`

## 3. Docs
- [x] 3.1 `docs/product.md` 7.1, `docs/roadmap.md`, `apps/server/CLAUDE.md`

Not done: a timing run against the real models, because tests never call real models and this PR is not deployed. The `timing: make-plan` log line (`draft` true or false) shows the gain once it is live.
