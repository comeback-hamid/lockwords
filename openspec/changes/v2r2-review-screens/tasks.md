## 1. Tests first
- [x] 1.1 `__tests__/review-v2-home.test.tsx`: Continue, the preparing line, Review home after the first round, Kai's line.
- [x] 1.2 `__tests__/review-v2-round.test.tsx`: a practice check looks the same; a skipped one leaves; Undo.
- [x] 1.3 `__tests__/deck-page.test.tsx`: the card is the review card's back, in the round's box; gray squares.
- [x] 1.4 `__tests__/decks-tab.test.tsx`: gray squares; the dot and where the Kai button goes.
- [x] 1.5 `__tests__/kai-notice.test.tsx`, `__tests__/api-round-2.test.ts`: the notice chat and the four calls.

## 2. Build
- [x] 2.1 `flashcard.tsx`: the back side is one part (`CardBack`); `CardBackAlone` for the deck page; `frame.ts` holds the room around the card.
- [x] 2.2 `decks/card-back.tsx`: the pop-up uses them.
- [x] 2.3 `decks/square.ts`: gray until the first review; used by the deck rows and the deck page.
- [x] 2.4 Review tab: Continue, the preparing line, Kai's line. Round: practice skip.
- [x] 2.5 Kai's notice: store, chat screen, card, the dot on the Kai button.
- [x] 2.6 Text keys and the 20 translations. `docs/product.md`, `docs/v2/behavior.md`, `docs/screens.md`.

## 3. Check
- [x] 3.1 Jest, typecheck, lint.
- [x] 3.2 One look at each changed screen on the simulator (against a stand-in for R1's routes).
- [ ] 3.3 Not done: a look against R1's real server, its PR (#136) was not in `v2` yet. The joined build gets this look.
