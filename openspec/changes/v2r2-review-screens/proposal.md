## Why
Hamid used TestFlight build 2 on 2026-12-03 and asked for changes (`docs/v2/round-2.md`). This is stream R2: the app side of parts 4, 5, 6 and 7. The server side of parts 6 and 7 is stream R1.

## What Changes
- **The word card on the deck page** is the review card's back side: the same component, in a box of the same size as the card in a round. No "Make a sentence", no flip, no swipe. The X closes it.
- **Level squares on a deck row and on the deck page:** gray for a word that was never reviewed, green from the first review.
- **"Continue" replaces "Learn 5 more words"** on "All cards done". It calls `POST /v1/review/next` and opens that round. With `canContinue: false` the screen says "New words are being prepared." and has no button. Review home shows "Continue" in place of "Start" when the first round of the day is done.
- **Practice checks** (`"practice": true`) look like every quick check. A skipped one does not come back as a card.
- **Kai's notice:** `GET /v1/kai/notice` is read when "All cards done" shows and when the Decks tab opens. A row with Kai on "All cards done" and a red dot on the round Kai button open a Kai chat with the notice: the lines, two options (one language, by the translation switch), the answer call; for step 2 the "What changed" card, "Show my plan" and the seen call.

Out of scope: the server rules (R1), deck pictures (R3), onboarding and the goal (R4), Android and the web.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `review/mobile`: the done screen, the start button after the first round, practice checks, Kai's notice.
- `decks/mobile`: the word card of the deck page, the color of the level squares, the dot on the Kai button.

## Impact
- App: `(tabs)/review.tsx`, `(tabs)/decks.tsx`, `app/review/round.tsx`, new `app/review/kai-notice.tsx`, `app/deck/[id].tsx`, `src/review/` (new: `frame.ts`, `kai-notice.ts`, `kai-notice-card.tsx`; `flashcard.tsx` gives its back side as a part), `src/decks/` (new: `square.ts`), four functions in `api/client.ts`, three text keys in 21 languages.
- One small prop on the shared `components/level-chain.tsx` (`colorOf`).
- No new package.
