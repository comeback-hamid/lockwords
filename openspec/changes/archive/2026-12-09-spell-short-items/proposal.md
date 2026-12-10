## Why
The live content test of 2026-12-10 (item 122) asked A2 learners to spell whole phrases: "Nice to see you again" (21 letters) and "at the end of August". Spell it is meant for single words. A long phrase is slow and hard to spell from sound for a beginner. Hamid asked the lead session to decide everything that night; the lead decided: Spell it only for items of 1 or 2 words.

## What Changes
- **Spell it only for items of 1 or 2 words.** A word or phrase with 3 or more words never comes as Spell it. It gets the other types of its level instead: pick the meaning, or fill the gap from its stage.
- Spell it rows made before this rule for a longer item are not used any more.
- No app change: the app shows whatever check the server sends.

## Capabilities
### Modified Capabilities
- `review/server`: which items can come as Spell it.

## Impact
- Server only: `src/review/round.ts` (`spellable`), `src/review/store.ts` (`checksOf`: no Spell it row for a longer item, and an old one is not read).
- No API, table or app change. Needs a server deploy.
