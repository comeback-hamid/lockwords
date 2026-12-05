## Why
Testers saw rounds of 1 or 2 words, and Hamid wants more practice, most of all for words the learner calls easy (`docs/v2/round-3.md` parts C and G). This is stream R6: the server side. The app side is R7.

## What Changes
- **Never a round of 1 or 2 (part C):** a round that starts (today's own round, or a new "Continue" round) with fewer than 10 items is filled with practice checks of words seen before, Hard first, once. A round with no item of its own, or nothing to practice, stays as it is.
- **Practice later in the same round (part G):** a Got it swipe answers with `practiceLater`, a practice check of that word. The app puts it after at least 3 other items. The server keeps it, so old builds get it at the end of the round when they read it again.
- Practice rules of round 2 hold. Too easy does not change. Quick checks among due words stay 1 in 3. The very first round keeps its 2 checks.
- `Round.cards` (V1 field) of `GET /v1/review` leaves out practice items.

## Capabilities
### Modified Capabilities
- `review/server`: today's round, "Continue", the Got it swipe, check answers and Undo.

## Impact
- Server: `src/review/` (round, shapes, store, routes), the swipe route in `src/routes/review.ts`, two store methods in `CardsStore`.
- Database: `review_days.filled` (migration 0028, add-only). The `practiced` value `later` marks a practice check that waits in the open round.
- Contract: `SwipeResult.practiceLater?`. `openapi.json` and the app's `schema.ts` made again.
