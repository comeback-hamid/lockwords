## 1. Tests first
- [x] 1.1 `__tests__/review-v2-round.test.tsx`: new swipe names sent, stamps and hint row, Undo button, quick checks (right, wrong, skip, undo), "Make a sentence".
- [x] 1.2 `__tests__/review-v2-home.test.tsx`: headline, deck line, widget card, All done counts, "Learn 5 more words".
- [x] 1.3 `__tests__/review-v2-tutorial.test.tsx`: five steps, wrong moves do nothing, nothing sent, the card stays.
- [x] 1.4 V1 tests of removed rules replaced (listed in the PR under `Tests replaced:`).

## 2. Build
- [x] 2.1 `api/client.ts`: `fetchReviewHome`, `fetchRoundItems`, `answerCheck`, `learnMore`, `closeWidgetCard`; swipe names.
- [x] 2.2 Round store holds items; saver saves swipes and check answers in order.
- [x] 2.3 Flashcard stamps and names; hint row; Undo button.
- [x] 2.4 `quick-check.tsx` and its place in the round.
- [x] 2.5 Review home, widget card, All done.
- [x] 2.6 `tutorial.tsx` and the tutorial mode of the round; `first-round.ts` for stream E.

## 3. Check and docs
- [x] 3.1 Jest, typecheck, lint; one look on the simulator.
- [x] 3.2 The app calls B2's real routes, typed from the OpenAPI file (`npm run api:gen` after #98). No sample data is left.
- Not done: closing the widget card by itself when the widget is set up. The app cannot see today whether the widget is on the lock screen.
- Not done: the line "SKIPPED · IT COMES BACK AS A NORMAL CARD" under a skipped check (Figma PR3). The word's card shows at once instead.
- [x] 3.3 `docs/roadmap.md`, `apps/mobile/CLAUDE.md`.
