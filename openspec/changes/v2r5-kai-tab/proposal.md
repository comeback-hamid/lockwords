## Why
Hamid, round 5 (`docs/v2/round-5.md`, parts A and E): Kai should be one tap away, as its own tab, not a button that floats on Decks. Deck pictures get a thin frame. Figma: V2 file, page "Kai tab · round 5 (2026-12-05)".

## What Changes
- Tabs are **Decks · Review · Kai**. Kai's chat is the Kai tab (no Close). Profile is a round button on the Kai tab and opens a Profile page with a back arrow.
- The round Kai button on Decks is removed. Kai's message after a round: a red dot on the Kai tab icon and a line on top of the chat that opens `/review/kai-notice`.
- Every deck picture sits in a frame (1px line color, round corners) on Decks and at the top of a deck page.
- PR B (later, after R11 and R13): the opener, the add row, "+ Add to my words", the word and deck cards, "+ New deck", taps and pops, the "Sounds and vibration" row.

## Capabilities
### Modified Capabilities
- `kai/mobile`: Kai is a tab.

## Impact
- App only: `src/app/(tabs)/` (`kai.tsx` moved from `src/app/kai.tsx`), `src/app/profile.tsx` (moved from the tabs), `src/kai-tab/`, `src/decks/`, `src/app/deck/[id].tsx`, `KaiHeader` gets `left`, 2 text keys in 20 languages, new tab icons.
- No server or table change.
