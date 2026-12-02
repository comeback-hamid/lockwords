## 1. Tests first
- [ ] 1.1 `__tests__/review-v2-round.test.tsx`: new swipe names sent, stamps and hint row, Undo button, quick checks (right, wrong, skip, undo), "Make a sentence".
- [ ] 1.2 `__tests__/review-v2-home.test.tsx`: headline, deck line, widget card, All done counts, "Learn 5 more words".
- [ ] 1.3 `__tests__/review-v2-tutorial.test.tsx`: five steps, wrong moves do nothing, nothing sent, the card stays.
- [ ] 1.4 V1 tests of removed rules replaced (listed in the PR under `Tests replaced:`).

## 2. Build
- [ ] 2.1 `api/client.ts`: `fetchReviewHome`, `fetchRoundItems`, `answerCheck`, `learnMore`, `closeWidgetCard`; swipe names.
- [ ] 2.2 Round store holds items; saver saves swipes and check answers in order.
- [ ] 2.3 Flashcard stamps and names; hint row; Undo button.
- [ ] 2.4 `quick-check.tsx` and its place in the round.
- [ ] 2.5 Review home, widget card, All done.
- [ ] 2.6 `tutorial.tsx` and the tutorial mode of the round; `first-round.ts` for stream E.

## 3. Check and docs
- [ ] 3.1 Jest, typecheck, lint; one look on the simulator.
- [ ] 3.2 Real routes of B2, or `Not done:` with what is still sample data.
- [ ] 3.3 `docs/roadmap.md`, `apps/mobile/CLAUDE.md`.
