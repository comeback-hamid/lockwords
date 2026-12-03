## Why
Hamid, 2026-12-03, after TestFlight build 2: "It's very important to have a picture for all decks." Today a deck row has a picture only when the deck is prepared (the next two decks); every other row is empty. `docs/v2/round-2.md` part 2 is the rule.

## What Changes
- **A picture library:** one picture per deck title of the 9 English templates (313 titles) and 12 general pictures, drawn once in the deck picture style and kept as small files next to the templates. They ship with the server.
- **`PlanDeck.pictureUrl` is always there**, for every deck of every kind, from the first `GET /v1/plan`. A deck with a template title shows the template picture. Any other deck shows the closest library picture at once (picked by words, no model call), then its own picture, drawn in the background.
- **A failed drawing keeps the closest picture.** Three tries, 10 minutes apart, then no more.
- **Learners who already have a plan** get pictures on their next read: nothing to run.
- "Making your plan" does not wait for any of this.

Out of scope: the app (it already shows `pictureUrl`); word pictures (unchanged); pictures for V1 learners with no plan.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `decks/server`: new: a picture on every deck of the plan.

## Impact
- Server: `src/plan/deck-picture.ts`, `src/plan/own-pictures.ts`, `GET /pictures/deck/{key}.webp`, three add-only columns on `decks` (`picture_id`, `picture_tries`, `picture_tried_at`), a queue `deck-own-pictures`, `scripts/deck-pictures-make.ts`, 325 WebP files (2.5 MB) in `apps/server/templates/pictures/`.
- The API shape does not change (`pictureUrl` was already in `PlanDeck`), so the app builds that are out keep working.
- Cost: the library was drawn with 17 image calls, once. A learner costs one image call only when their plan has decks of their own.
