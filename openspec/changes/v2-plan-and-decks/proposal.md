## Why
V2 gives the learner a plan for their next 1,000 words (about 40 decks) in place of decks made one by one with Kai. Hamid approved the V2 screens on 2026-12-02. This is stream B1 of `docs/v2/README.md`: the server part the app streams build against (`docs/v2/contract.md` sections 1, 3 and 4).

## What Changes
- **A learner's plan:** an ordered list of decks. A deck is a skeleton (name, words, 5 spare words), preparing, or ready.
- **Make the plan:** `POST /v1/plan` picks the template for the learner's level and goal, tailors it with one strong model call (the first deck is the most personal one), checks the result with code and saves it. `GET /v1/plan/status` reports the steps. A learned language with no template gets a skeleton made by the model.
- **Read and change it:** `GET /v1/plan`, `PUT /v1/plan/order`, `DELETE /v1/plan/decks/{id}`.
- **Preparation:** a background job turns a skeleton deck into a ready one (translation, example, meaning for the top band, picture, two quick checks per word). Only the deck in use and the next two are kept ready.
- **Deck page:** `GET /v1/decks/{id}` gains `state` and `cardReady`; `GET /v1/cards/{id}` gives the card back.
- **Profile:** the new fields of contract section 1.
- **BREAKING (inside `v2` only):** the V1 word plan (three deck ideas) moves from `GET /v1/plan` to `GET /v1/word-plan`. The app does not call it; Kai's chat still reads the kept ideas.

Out of scope: review rules, swipes, the round, quick-check answers (stream B2); the stored name of "Random Words N" decks and Kai's button text (stream H).

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `decks/server`: new: the plan, its preparation, the deck page state and the card back.

## Impact
- Server: new `src/plan/`, `src/db/plan.ts`, `src/llm/tailor-plan.ts`, `src/llm/quick-checks.ts`, one migration (new columns on `profiles`, `decks`, `cards`; new tables `plans`, `quick_checks`). Small edits in `db/schema.ts`, `app.ts`, `index.ts`, `routes/decks.ts`, `routes/progress.ts`, `routes/review.ts`, `onboarding/profile.ts`, `db/profiles.ts`, `db/decks.ts`.
- App: nothing in this change. `openapi.json` is made again.
- AI cost: one plan call per learner, then two text calls and one picture call per prepared deck.
