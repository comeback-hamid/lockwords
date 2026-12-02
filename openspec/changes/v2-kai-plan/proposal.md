## Why
V2 gives the learner a plan for their next 1,000 words. The learner must be able to change it by talking: "too easy, make it harder", "more phrasal verbs", "no travel decks", "add decks about cooking" (`docs/product.md` 7.2, the Kai button). This is stream H of `docs/v2/README.md`. The approved Figma screens K1 to K5 and `docs/product.md` are the spec.

## What Changes
- **Change my plan (server):** a new Kai ability (`src/kai/abilities/plan.ts`). When the learner asks for a change, Kai says so in one line and the server starts a background job. The job makes one strong model call with the decks that can change and the request, applies the answer, checks it with the plan's own check (shape, duplicates, level rules) and saves it. Only decks that are **not started** change. A changed deck that was prepared is a skeleton again and is prepared again. Then Kai says what changed, with a card: decks added, decks made harder, decks changed, decks removed, and the line "Decks you already started did not change." Options: "Change something else" and "Show my plan".
- **The opening (K1):** Kai opens with short bubbles (hello, what Kai can do, "What do you need?") and four tap options: Change my plan, Make my own deck, Add a word, Ask a question.
- **Options in the learner's language:** every tap option also has its text in the learner's own language. With the translation switch on, the app shows only that one.
- **The translation switch** starts on for A0 and A1 (was A1 and A2).
- **Add a word:** the button and the answer name the deck by its month, "Random words · December", as the Decks tab does.
- **Own deck, a question:** as in V1. An own deck gets its place right after the deck in use (the plan's own rule).
- **App:** the chat behind the Kai button shows the four options, the "What changed" card and the two options after it. "Show my plan" closes the chat; the Decks tab reads the plan again.
- Everyone can change the plan. No limit.

Out of scope: changing the learned language or the goal from the chat, translations of the app text (F2).

## Capabilities
### Modified Capabilities
- `new-words/server`: the plan ability, the opening, option translations, the switch's start value, the month name of the single-word deck.
- `new-words/mobile`: the four options, the card, "Show my plan".

## Impact
- Server: `src/kai/abilities/plan.ts` (new), `src/kai/plan-change.ts` (the job), `src/llm/change-plan.ts` (the model call), `src/db/plan-changes.ts`, a migration (table `plan_changes`, three columns on `kai_messages`), `src/kai/chat.ts`, `src/llm/kai-chat.ts`, `src/db/kai.ts`, `src/routes/kai-chat.ts`, `src/decks/random-words.ts`, lines in `app.ts` and `index.ts`. In stream B1's code only one small addition: `checkSkeleton` takes the words the learner already has (`taken`).
- App: `src/app/kai.tsx`, `src/new-words/`, `src/api/client.ts` (my calls), `src/i18n/en.json`. `src/components/chat/` is not changed.
- Docs: `docs/v2/contract.md` (new section 10), `docs/product.md` 7.2, both `CLAUDE.md` files, `docs/roadmap.md`.
