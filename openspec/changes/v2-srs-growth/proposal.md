## Why
Hamid, 2026-12-09, feedback item 107 ("SRS and plant growth"). A new word jumped to stage 2 on its first Got it, so the plant skipped the seed and the sprout. One Hard threw a grown word back to stage 1. A new word and a seed looked the same (both stage 0). The rule is now `docs/product.md` 7.5.

## What Changes
- **Unseen or planted.** A word the learner never swiped is unseen (`cards.planted_at` is null). The first Got it or Hard plants it as a seed (stage 0), back the next day. Stages 0 to 5 are seed, sprout, young plant, bud, flower, full bloom.
- **Slow growth.** A planted word that is remembered on or after its day grows one stage. It then waits 1, 3, 7, 30, 30 or 90 days (stage 0 to 5).
- **Hard keeps the stage.** Hard or a wrong answer: the same stage, back tomorrow, a hard word. Two misses in a row on different days: down one stage, never below seed (`cards.misses`, `cards.last_miss_at`).
- **The hard mark** goes when the word is remembered twice in a row. (It was: at stage 3.)
- **Too easy gives a harder word.** The spare that takes the place is rarer than the word taken out (English frequency rank), or the rarest spare left.
- **A due seed is a review word.** It uses none of today's new words and can come as a quick check.
- **History and undo** keep and give back the whole state (planted day, misses).
- **The day's numbers:** planted, watered, and new: `grew`.
- **Old learners:** one database update. A word at stage 1 to 5 is planted (its stage stays). A word at stage 0 is unseen.
- **Old apps keep working.** `stage` stays 0 to 5. Every new API field is optional (`docs/v2/contract.md` 3, 5, 6).
- **The app (its own PR):** a word not met yet has no plant, "N planted · M to go" on a deck, the grow animation, Kai's day-1 line, the Figma file.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `review/server`: the swipe rules (Easy / Got it, Hard), the hard words list, the summary, undo.
- `review/mobile`: how a word's growth is shown (app PR).

## Impact
- Server: `src/review/srs.ts`, `day.ts`, `harder.ts` (new), `summary.ts`, `store.ts`, `shapes.ts`, `routes.ts`; `src/db/growth.ts` (new) and every query that asked "stage 0" to mean new; `src/profile/memory.ts`; `src/plan/routes.ts`; migration `0035_srs_growth.sql`.
- API: new optional fields only. `planted` on cards, `growth` and `planted` on a plan deck, `plantedWords` on the plan, `unseen` / `planted` / `waitsInDays` on memory, `today.grew` on the summary, `plantedGotItBackInDays` on the rules.
- App: no change in this PR (the generated API types only).
