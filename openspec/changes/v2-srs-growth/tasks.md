## 1. The rule (server)
- [x] 1.1 Tests first (`test/unit/srs-growth.test.ts`, `test/integration/srs-growth.test.ts`), seen failing.
- [x] 1.2 `cards.planted_at`, `misses`, `last_miss_at`; migration `0035_srs_growth.sql` with the one-time update.
- [x] 1.3 `applySwipe`: plant a seed, grow one stage, waits 1, 3, 7, 30, 30, 90; Hard keeps the stage; two misses in a row go down one; hard clears at the second Got it in a row.
- [x] 1.4 Too easy: a harder spare (`src/review/harder.ts`).
- [x] 1.5 "New" and "started" mean unseen and planted everywhere (`isPlanted`, `src/db/growth.ts`). A due seed is a review word.
- [x] 1.6 History rows keep the planted day and the misses; undo gives them back.
- [x] 1.7 Summary: `grew`.

## 2. The API (server)
- [x] 2.1 New optional fields: `planted` on cards, `growth` / `planted` on a plan deck, `plantedWords`, memory `unseen` / `planted` / `waitsInDays`, `today.grew`, `plantedGotItBackInDays`.
- [x] 2.2 `openapi.json` and the app's `schema.ts` made again. The app's typecheck and Jest pass with no app change.

## 3. Tests that checked the old rule
- [x] 3.1 Rewritten with the same intent for the new rule. The list is in the server PR ("Tests replaced").

## 4. Docs
- [x] 4.1 `docs/product.md` 7.5, `docs/v2/contract.md`, `docs/architecture.md`, `apps/server/CLAUDE.md`, `docs/roadmap.md`.

## 5. The app (app PR)
- [x] 5.1 A word not met yet has no plant (a soil dot); a seed is a planted word. Read `planted`; fall back to `stage === 0`. (app PR)
- [x] 5.2 "N planted · M to go" on a deck. (app PR)
- [x] 5.3 The grow animation when a word reaches a higher stage. (app PR)
- [x] 5.4 Kai's day-1 line. (app PR)
- [x] 5.5 The intro card's times stay as approved (New words · 1 day · 3 days · 1 week · 1 month · Mastered). Not done: a stamp that reads `plantedGotItBackInDays`, because no screen shows a number of days (the stamp says LESS REVIEW).
- [x] 5.6 The Figma file. (app PR)

## 6. Hamid's answers of 2026-12-09 (server PR "Practice shows early, and an extra round always has words")
- [x] 6.1 Practice shows early: every type of the ladders one stage earlier; a seed gets pick the meaning. Tests: the first round and the day-2 round hold practice; Make a sentence comes after the light types.
- [x] 6.2 The intro card's labels stay as they are. Nothing to do.
- [x] 6.3 Extra rounds: never empty. New words (past the day's cap) and early reviews in turns; an early review that is right changes nothing, a Hard is a Hard; it counts as watered.
- [x] 6.4 Docs: `docs/product.md` 7.2 and 7.5, `docs/v2/contract.md` 5, `apps/server/CLAUDE.md`, the roadmap.

## Not done
- Not done: the V1 Progress forecast (`src/progress/numbers.ts`, "master by" date) still uses the old waits. No V2 screen shows it.
