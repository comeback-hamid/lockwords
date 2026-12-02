## 1. Server
- [ ] 1.1 `checkSkeleton` takes `taken` (words the learner already has). The only change in stream B1's code.
- [ ] 1.2 `src/llm/change-plan.ts`: the prompt, the answer shape, `applyChange` (pure), the stand-in.
- [ ] 1.3 Table `plan_changes`, three columns on `kai_messages`; `src/db/plan-changes.ts`.
- [ ] 1.4 `src/kai/plan-change.ts`: the job (inline for tests, pg-boss for real).
- [ ] 1.5 `src/kai/abilities/plan.ts`: the ability; the turn starts a change; the event `plan_changed`; the card.
- [ ] 1.6 The opening with four options; `choices` and `menu`; the switch starts on for A0 and A1.
- [ ] 1.7 The single-word deck's month name in the chat.
- [ ] 1.8 Tests, `openapi.json`, contract section 10.

## 2. App
- [ ] 2.1 `client.ts`: the event, the change's state.
- [ ] 2.2 `src/app/kai.tsx`: four options, one-line options, waiting for a change, the card, "Show my plan".
- [ ] 2.3 Texts through `t()`. Jest, typecheck, lint. One look on the simulator.

## 3. Docs
- [ ] 3.1 `docs/product.md` 7.2, both `CLAUDE.md` files, `docs/roadmap.md` row H.
