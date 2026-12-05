## 1. Tests
- [x] 1.1 `test/unit/review-round3.test.ts`: the fill order, the check that waits.
- [x] 1.2 `test/integration/review-round3.test.ts`: practiceLater, undo, wrong = Hard, the fill of today's round and of Continue.
- [x] 1.3 Round-2 tests whose rule changed are replaced (listed in the PR).

## 2. Build
- [x] 2.1 `round.ts`: `fillOf`, `waitingOf`, `practiceCheck` takes a waiting check first.
- [x] 2.2 `store.ts`: seen words, waiting words, `fill`, `practiceLater`, Undo of a Got it and of a waiting check.
- [x] 2.3 `shapes.ts`, `routes.ts`, `routes/review.ts`: the fill, the waiting checks at the end, `practiceLater`.
- [x] 2.4 Docs: contract, product, behavior. `openapi.json`, `schema.ts`.
