# Tasks

Three PRs, one per group below, in this order. Groups 1 and 2 are server only; old app builds keep working with each. Group 3 is the app, after groups 1 and 2 are merged and deployed. Each group has at most 6 tasks.

## 1. Server, the level (PR A)

- [x] 1.1 Tests first for the level rule (every row of the table in design.md D1, Brand new, no test, a bad test value), and for Kai's chat, the Kai tab, the opener and `practiceOf` reading the plan level; run them, see them fail. Then change `levelCode` and the readers. Done when `npm test -w @lockwords/server` is green.
- [x] 1.2 Tests first for the estimate and profile answers (`planLevel` with `level` in the request; none without it; profile with and without a test); see them fail. Then the routes and `npm run openapi`. Done when the tests pass, `openapi.json` has only additive changes, typecheck, lint and CI are green, and the written result (request and answer from the local server) is in the PR.

## 2. Server, the deck-fit check (PR B)

- [x] 2.1 Tests first for the migration and the stores: `kai_notices.about`, kind `fit`, `plan_changes.source`, summary `easier` and `kept`, a closed first-round row for learners with 10+ real swipes; see them fail on the real test database. Then the migration (`npm run db:generate`) and the stores. Done when the database tests pass.
- [x] 2.2 Tests first for the deck-fit check with the fixture maker, for both data sources (the first round's 10 swipes, a notice's 20): keeps fitting decks; both ways in one check; at most 6 seen, 3 changed, 5 words; unknown deck or word left out; started (also the current deck), own, single-word and preparing decks untouched; a deck started meanwhile; all keep is `done` with an empty summary; a failed judge changes nothing; content writer and level check run on changed decks; `keepPrepared` after. See them fail. Then `src/plan/fit.ts`, `src/llm/deck-fit.ts` (with the judge's question from design.md D8), the `FitChanger` in `runPlanChange`, the `DECK_FIT` switch. Done when the tests pass.
- [x] 2.3 Tests first for the first-round read in `src/kai/notice.ts` (10 real swipes, Undo, tutorial moves, the 2 checks or a read, once, the sign at 10, no quiet time, the 20-swipe notice counting from the 10th swipe); see them fail. Then the code. Done when the notice tests pass.
- [x] 2.4 Tests first for the 20-swipe notice on the check (D12): easy tells and starts the check at once; hard asks, yes starts it and answers with `planChange`, no changes nothing; quiet 7 days after; a row watching from before ends as today; no word is swapped any more. See them fail. Then `notice.ts` (`deckFit` in place of `nextCards`), remove `next-cards.ts`, `next-words.ts`, the queue worker and the store parts only they use. The old tests of the next-10-cards rule are replaced and listed under `Tests replaced:` in the PR. Done when all server tests pass.
- [x] 2.5 Tests first for what Kai says (flow 1: no new rows; flow 2: easy and hard as before in shape, first-round easy and hard as tell + `ok`, results as part changed; flow 3: also `fit` with `ok` and `plan`; text with the message's id closes a fit row; the card lines `fitKept`, `fitNone`, the failed line; the new and changed script lines of design.md D6 in the learned language with the learner's own under it). See them fail. Then `notice.ts`, `notice-routes.ts`, `src/kai/script.ts`, `npm run openapi`. Done when the tests pass.
- [x] 2.6 The eval with the real models (keys from `~/.config/lockwords/secrets.env`, never printed): 5 test learners whose first deck was easy by luck and whose next decks fit, 5 whose plan is truly one level low, and 5 notice cases (20 swipes, mixed next decks). Bar: all keep for 4 of 5 lucky learners; at least one deck harder for 4 of 5 low learners; in the notice cases only the decks that do not fit change. The result and the cost go in the PR. Then typecheck, lint, all server tests, CI green, and the written result for one yes.

## 3. Mobile (PR C)

- [x] 3.1 Tests first (component tests): the estimate line shows when `planLevel` differs and not otherwise, in the loading, error, starting-fresh and guessing states; the pick goes with the estimate request; Profile shows `planLevel`, or the test level with an older server. See them fail. Then `estimate.tsx`, `api/client.ts` (after `npm run api:gen`), `profile/texts.ts`, the new text through `t()` in every language (`npm run i18n:translate`, `npm run i18n:check`). Done when Jest, typecheck and lint pass.
- [x] 3.2 Tests first: the app asks with `flow=3`; after the Day 1 card the Kai tab opens with the first-round message; "Cool, I'll keep swiping 👍" goes back to Review and the next round; kind `fit` shows "Change my plan", which sends the text to Kai's chat with the message's id and Kai's plan talk goes on; the notice's new lines; the later card shows `easier` and the kept line; `kai_notice_shown` has `kind` and `first_round`. See them fail. Then `review/kai-notice.ts`, `kai-tab/notice-talk.ts`, `analytics/events.ts`. Then one Maestro flow with the one area tag `kai` that records `e2e/videos/b20-level-fit.mp4` (an easy first round with the stand-in server). Done when Jest, typecheck and lint pass and one look on the simulator shows the talk.
  Not done: the Maestro flow `e2e/videos/b20-level-fit.mp4` and the look on the simulator. The coordinator said to skip simulator and Maestro in this PR; the lead does the integrated check on the phone.

## 4. Docs (in PR C)

- [x] 4.1 `docs/product.md` lines listed in design.md D10; `docs/v2/contract.md` (estimate, profile, notice fields, the option `plan`); `docs/events.md`; `docs/roadmap.md` rows. (`docs/vocab-engine.md` is already changed in the spec PR.) Done when the pre-commit hook rebuilt `docs/*.html` and `openspec validate --all --strict` passes.

## 5. Rollout

- Full tests (Maestro area runs for onboarding and kai, browser tests, a verifier agent) come last, after Hamid's first yes (AGENTS.md, How every change goes). Only the change's own flow runs before it.
- `/opsx:archive` is the last commit of PR C, after Hamid's second yes.
