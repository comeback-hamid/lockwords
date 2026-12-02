## Why
V2 changes what a review round is (Hamid, 2026-12-02; `docs/product.md` 7.2 "V2 changes" and 7.5). This is stream B2 of `docs/v2/README.md`: the server rules the Review screens (stream D) build against (`docs/v2/contract.md` section 5).

## What Changes
- **Swipe names:** `got_it`, `hard`, `too_easy`. The V1 names `easy` and `known` are still taken until the app streams are merged.
- **Too easy:** the word leaves the deck and one of the deck's spare words takes its place as a new card, prepared in the background (meaning, example, picture, quick checks, sound).
- **New words per day:** a round is the words due today, then today's new words up to the learner's `wordsPerDay`, in plan order. `POST /v1/review/more` adds 5. **BREAKING (inside `v2` only):** this replaces "every word of a new deck is in Review at once".
- **Quick checks in the round:** the round is a list of items, card or check. At most 1 check in every 5 items, only for a word marked Got it the last time. The learner's very first round has exactly 2.
- **Answers:** `POST /v1/checks/{id}/answer`. Right = up one stage, wrong = Hard, skipped = nothing changes. Undo also takes back an answer.
- **Review home:** `GET /v1/review/home` and `POST /v1/widget-card/close`.
- **Summary:** counts are Got it / Hard / Too easy.

Out of scope: every screen (stream D), the plan itself (B1), the widget plan (unchanged).

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `review/server`: the round, the swipes, undo and the summary change; quick checks, "Learn 5 more", Review home and the widget card are new.

## Impact
- Server: new files in `src/review/` (`round.ts`, `store.ts`, `spare.ts`, `routes.ts`), edits in `src/review/srs.ts`, `src/review/summary.ts`, `src/routes/review.ts`, `src/db/cards.ts`, and my lines in `db/schema.ts`, `app.ts`, `index.ts`. One migration: table `review_days`, `cards.replaces_card_id`, `users.widget_card_closed_at`.
- App: nothing in this change. `GET /v1/review` still sends the V1 field `cards` next to `items`, and the summary still sends `easy` and `known`, so the screens of today keep working until stream D is merged.
- AI cost: one small text call for the card and one for its checks, one small picture and one sound per "Too easy" word that has a spare.
