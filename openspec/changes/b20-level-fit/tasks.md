# Tasks

Two PRs. PR 1 is group 1 (server only; old app builds keep working). PR 2 is groups 2 to 4 (the app), after PR 1 is merged and deployed.

## 1. Server (PR 1, merged first)

- [ ] 1.1 Tests first for the level rule (every row of the table in design.md D1, Brand new, no test, a bad test value), and for Kai's chat, the Kai tab, the opener and `practiceOf` reading the plan level; run them, see them fail. Then change `levelCode` and the readers. Done when `npm test -w @lockwords/server` is green.
- [ ] 1.2 Tests first for the estimate and profile answers (`planLevel` with `level` in the request; no `planLevel` without it; profile with and without a test); see them fail. Then the routes, `npm run openapi`. Done when the tests pass and `openapi.json` has only additive changes.
- [ ] 1.3 Tests first for the migration and the store: `kai_notices.about`, kind `fit`, `plan_changes.source`, summary `easier` and `kept`, a closed first-round row for learners with 10+ real swipes; see them fail on the real test database. Then the migration (`npm run db:generate`) and the stores. Done when the database tests pass.
- [ ] 1.4 Tests first for the first-round read in `src/kai/notice.ts` (10 real swipes, Undo, tutorial moves, the 2 checks or a read, once, the sign at 10, no quiet time, the 20-swipe notice counting from the 10th swipe); see them fail. Then the code. Done when the notice tests (old and new) pass.
- [ ] 1.5 Tests first for what Kai says and the flows (flow 1: nothing; flow 2: easy and hard as tell + `ok`, later changed; flow 3: also `fit`; `ok` and `seen` move the row; the card lines `fitKept`, `fitNone`, the failed line); see them fail. Then `notice.ts`, `notice-routes.ts`, the 5 script lines in `src/kai/script.ts`. Done when the tests and `npm run openapi` pass.
- [ ] 1.6 Tests first for the deck-fit check with the fixture maker: keeps fitting decks; both ways in one check; at most 6 seen, 3 changed, 5 words; unknown deck or word left out; started, own, single-word and preparing decks untouched; a deck started meanwhile; all keep is `done` with an empty summary; a failed judge changes nothing; content writer and level check run on changed decks; `keepPrepared` after. See them fail. Then `src/plan/fit.ts`, `src/llm/deck-fit.ts`, the `FitChanger` in `runPlanChange`, the `FIRST_ROUND_FIT` switch. Done when the tests pass.
- [ ] 1.7 The eval with the real models (keys from `~/.config/lockwords/secrets.env`, never printed): 5 test learners whose first deck was easy by luck and whose next decks fit, and 5 whose plan is truly one level low. Bar: all keep for 4 of 5 lucky learners; at least one deck harder for 4 of 5 low learners. Write the result and the cost in the PR. Then typecheck, lint, all server tests, CI green, and the written result (the request and the answer from the local server) for one yes.

## 2. Mobile (PR 2)

- [ ] 2.1 Tests first (component tests): the estimate line shows when `planLevel` differs and not otherwise, in the loading, error, starting-fresh and guessing states; the pick goes with the estimate request; Profile shows `planLevel`, or the test level with an older server. See them fail. Then `estimate.tsx`, `api/client.ts` (after `npm run api:gen`), `profile/texts.ts`, one new text through `t()` in every language (`npm run i18n:translate`, `npm run i18n:check`). Done when Jest, typecheck and lint pass.
- [ ] 2.2 Tests first: the app asks with `flow=3`; after the Day 1 card the Kai tab opens with the first-round message; `Cool, I'll keep swiping 👍` goes back to Review and the next round; kind `fit` has no card; the later card shows `easier` and the kept line; `kai_notice_shown` has `kind` and `first_round`. See them fail. Then `review/kai-notice.ts`, `kai-tab/notice-talk.ts`, `analytics/events.ts`. Then one Maestro flow with the one area tag `kai` that records `e2e/videos/b20-level-fit.mp4` (an easy first round with the stand-in server). Done when Jest, typecheck, lint pass and one look on the simulator shows the talk.

## 3. Docs (in PR 2, after Hamid's yes on the spec)

- [ ] 3.1 `docs/product.md` lines listed in design.md D10; `docs/vocab-engine.md` only as Hamid answers question 1; `docs/v2/contract.md` (estimate, profile, notice fields); `docs/events.md`; `docs/roadmap.md` rows. Done when the pre-commit hook rebuilt `docs/*.html` and `openspec validate --all --strict` passes.

## 4. Rollout

- Full tests (Maestro area runs for onboarding and kai, browser tests, a verifier agent) come last, after Hamid's first yes (AGENTS.md, How every change goes). Only the change's own flow runs before it.
- `/opsx:archive` is the last commit of PR 2, after Hamid's second yes.
