## 1. Server
- [x] 1.1 `checkSkeleton` takes `taken` (words the learner already has). The only change in stream B1's code.
- [x] 1.2 `src/llm/change-plan.ts`: the prompts, the answer shape, `applyChange` (pure), the stand-in. One strong call says what changes; the fast model writes the words, 6 decks per call, at the same time (one call for everything took almost 6 minutes with the real model and failed).
- [x] 1.3 Table `plan_changes`, three columns on `kai_messages`; `src/db/plan-changes.ts`.
- [x] 1.4 `src/kai/plan-change.ts`: the job (inline for tests, pg-boss for real).
- [x] 1.5 `src/kai/abilities/plan.ts`: the ability; the turn starts a change; the event `plan_changed`; the card.
- [x] 1.6 The opening with four options; `choices` and `menu`; the switch starts on for A0 and A1.
- [x] 1.7 The single-word deck's month name in the chat.
- [x] 1.8 Tests, `openapi.json`, contract section 10.

## 2. App
- [x] 2.1 `client.ts`: the event, the change's state.
- [x] 2.2 `src/app/kai.tsx`: four options, one-line options, waiting for a change, the card, "Show my plan".
- [x] 2.3 Texts through `t()`. Jest, typecheck, lint. One look on the simulator.

## 3. Docs
- [x] 3.1 `docs/product.md` 7.2, both `CLAUDE.md` files, `docs/roadmap.md` row H.
- Not done: **changing the learned language or the goal from the chat** (stream C left the Profile rows for it). It means a new plan, not a change of this one, and no screen is designed for it.
- Not done: **a Maestro flow** for this chat. V2 runs no Maestro per PR (`docs/v2/README.md`); it comes with the full tests after Hamid's yes on the joined build.
- Not done: the stand-in Kai (local runs with no AI key) still speaks Spanish, as before. The look on the simulator was done with the real AI.
