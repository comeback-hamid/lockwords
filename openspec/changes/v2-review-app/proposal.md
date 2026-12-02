## Why
V2 changes Review (`docs/product.md` 7.2 "V2 changes", `docs/v2/behavior.md`, Figma R1, R1b, A3 to A5c, PR1 to PR3, A9, O12a to O12e; Hamid approved the screens on 2026-12-02). This is stream D: the app side. The server side is stream B2.

## What Changes
- **Swipes:** → Got it · ← Hard · ↑ Too easy, with the new hint row and stamps. The app sends `got_it`, `hard`, `too_easy`. The server decides every level.
- **"Use it" is shown as "Make a sentence".** Nothing else about it changes.
- **Undo** is a button under the progress bar, on the right. It also takes back a quick-check answer or skip.
- **Quick checks:** a round is a list of items, each a card or a check (fill the gap, pick the meaning). Right: green, then on. Wrong: red and green, a tap goes on. Any swipe skips it (stamp SKIP). Kai says nothing.
- **Review home:** Kai, one headline with two numbers, the deck the new words come from, Start, one small line. A green widget setup card on top while the server says it is open.
- **All done:** counts say Got it / Hard / Too easy; "Learn 5 more words" starts five more.
- **First-round tutorial:** opened with `tutorial=1`, a dark panel teaches five steps on the first card. The practice moves are not sent to the server, so the word stays in the round.
- **BREAKING (inside the app):** the round store holds items, not only cards.

Out of scope: Android and the web (V2 is iOS only for now), the tutorial in the learner's own language (stream F2 translates the keys), the server rules (B2).

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `review/mobile`: changed: start screen, swipes, undo, done screen, end of the first round. New: quick checks, widget setup card, first-round tutorial.

## Impact
- App: `(tabs)/review.tsx`, `app/review/round.tsx`, `src/review/` (new: `quick-check.tsx`, `tutorial.tsx`, `first-round.ts`, `types.ts`), a few functions in `api/client.ts`, text keys in `i18n/en.json`.
- No new native package. The vibration uses React Native's own `Vibration`.
- Server routes used: `docs/v2/contract.md` section 5.
