## 1. Mobile
- [x] 1.1 Tests first: `__tests__/rate-prompt.test.ts` (the rule, the day count, a round that went well, the ask and what it keeps, the round card of the Review tab). Run them, see them fail.
- [x] 1.2 `npx expo install expo-store-review`; the web stand-in `src/rate/store-review.web.ts`; the Jest stand-in in `jest.setup.tsx`.
- [x] 1.3 `src/rate/rule.ts` (`mayAsk`, `wentWell`, `roundDone`, `asked`), `src/rate/state.ts` (`lockwords.rate`, in `SECURE_KEYS`).
- [x] 1.4 `src/rate/ask.ts`: `maybeAskForReview()` and `watchRounds`; one line in `(tabs)/review.tsx`; `failedSaves()` in `src/review/saver.ts`.
- [x] 1.5 Jest, typecheck, lint.
- [ ] 1.6 Not done: the analytics event `review_prompt_shown`, the `track()` helper is in another change that is not merged yet. A comment marks the place in `src/rate/ask.ts`.
- [ ] 1.7 Not done: a Maestro flow, the phone's prompt cannot be driven by Maestro and the overnight helpers run no simulator.

## 2. Docs
- [x] 2.1 `docs/product.md` 7.2 ("Rate the app"), `docs/roadmap.md`, `apps/mobile/CLAUDE.md`.

## 3. Rollout
- [ ] 3.1 The lead checks on the simulator (a debug build shows the prompt on every ask) and makes build 18.
- [ ] 3.2 Hamid's yes on the rule; archive.
