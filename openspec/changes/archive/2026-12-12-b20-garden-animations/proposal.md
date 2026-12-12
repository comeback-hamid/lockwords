## Why
Hamid (2026-12-12): "Use these animations from now on, and update Figma." He gave the developer handoff **"Kai & the word garden · Lockwords 2.2"** (`~/Downloads/Lockwords-Kai-Garden.html`). It holds Kai 2.1 (new artwork and motion) and a new word garden: every word is a plant in a terracotta pot, and each practice event has its own short animation (plant, water, grow, step back). The app today has Kai 2.0 and still pictures of plants on a soil patch.

Epic (`docs/roadmap.md`): the V3 look on `v2` (Kai, after `v2-kai-animations`, and the garden, after item 107 "SRS and plant growth"), build 20. The roadmap has no build 20 row yet; the build PR adds it (this spec PR does not edit `docs/roadmap.md`).

## What Changes
- **Kai moves by the 2.2 guide everywhere.** The guide replaces `docs/design/CHARACTER-KAI-V2.html` (same path). `npm run kai:spec` copies its numbers again. New artwork for every part (the pot now has an open book and a seed stamp), the face sits 8 units higher, new timings for breathing, blinking, sway and the leaf spring, new key frames for 17 states (the tap is now a tuck and pop of the head, not a squash of the whole body), and three small renderer fixes (Reduce Motion, prop swaps). State names and the 39 app mappings do not change, so no screen changes its code.
- **Small Kai follows the guide's size rules:** under 48 pt the head-only avatar drawing; under 64 pt no props (already in the app).
- **The widget and splash Kai** are drawn again from the 2.2 artwork (today they come from the old Figma export in `src/kai/v3/parts.ts`).
- **New word garden look.** A word's plant is the 2.2 still: a plant in a terracotta pot on a cream circle (64-unit art). The stages keep their numbers 0 to 5 (seed, sprout, young plant, bud, flower, full bloom). A word not planted yet is the **empty pot** (it replaces the soil mound of build 18).
- **One shared component, `WordPlant`** (props: stage, optional event `{ id, action: plant | water | grow | back, from }`, size, label). With no event it draws the still. With a fresh event it plays the one clip of that event once and ends on the still. Reduce Motion: the still at once.
- **The app picks the event itself** from what it already knows: the word before the save (`planted`, `stage`) and the save's answer (`planted`, `stage`, `known`). No server change.
- **Where it plays:** the round's grow note (`GrowNote`) plays the grow clip. The end-of-practice cards of the parallel change `b20-practice-minutes` ("you planted these words", "you watered these words") use `WordPlant` with the plant, water, grow or back clip for each word. Every other place (word rows, the card, the garden, the widget) shows the still.
- **Every screen that shows a plant switches to the new stills** (list in design.md).
- **Only the 2.2 animations, everywhere** (Hamid, 2026-12-12). The day-end big pictures (today `DayCounts` on the round card and "All done for today"; after `b20-practice-minutes`, its "See you tomorrow" page and the headers of its planted and watered cards) use the 2.2 `plant` clip and a 2.2 `water` clip at 96 pt. **The seed and watering-can moves of draft PR #358 are dropped**; #358 itself is not edited here.
- **Kai's "eager" move** on the practice more page of `b20-practice-minutes` is not in 2.2. Hamid makes it; until then that page plays 2.2's `cheer`.
- **Figma (V3 file `r8NCAP58oDg6gIE0vaaFjl`) is updated** by the build session: Kai component set, garden stages, empty pot, and the frames that show plants (list in design.md).

Out of scope: the end-of-practice cards themselves (`b20-practice-minutes`); new sounds or haptics (the garden plays visuals only); any change to SRS rules or to the server; the Lottie, WebP and earlier `Garden-Animations` files (2.2 replaces them, see design.md); Kai's new `eager` state and the one-colour lock screen plants until Hamid makes them (design.md, "Missing from 2.2").

Analytics events: none.
Other languages: no new text, except the screen reader name of the empty pot, which already exists (`common.stage.unseen`). Easy mode: nothing.

Figma frames touched (V3, from `docs/screens.md`): Kai · character page (Kai component set 4033:206 … 4033:242, garden stages 4035:353 … 4035:390 and 6058:1876, unseen 6118:233), Foundations 6022:2, intro 4 (6062-7476), R1 (6008-5), R1b (6132-2809), D1 to D4 (6014-4, 6014-354, 6062-8444, 6014-545), P1 (6017-4), K2/K3 (6012-226, 6012-379), W1 to W3b, the Dark page (6062-17750 …), O0a logo mark (6062-5589).

## Capabilities
### New Capabilities
- `garden/mobile`: how a word's plant is drawn and how a practice event animates it, on every screen.

### Modified Capabilities
- `kai/mobile`: live Kai follows guide 2.2 (artwork, timings, small sizes, widget and splash pictures). Added requirements only, so the open change `v2-kai-animations` is not touched.

## Impact
- `apps/mobile/src/kai/v3/` (spec JSON, engine fixes, avatar under 48 pt), `src/kai/v3/parts.ts` and the widget and splash scripts.
- New `apps/mobile/src/garden/` (`WordPlant`, the garden data, the event helper). `src/components/plant-stage.tsx`, `src/components/garden.tsx`, `src/review/grow-note.tsx`, `src/widgets/plant-files.ts` and every screen that passes `bare`.
- New stills in `apps/mobile/assets/garden/` (SVG source and PNGs for the widget).
- `docs/design/CHARACTER-KAI-V2.html` replaced by the 2.2 handoff.
- No new package, no native code, no new dev build, no server change. Web and Android keep working (react-native-svg and Reanimated only).
- Shared with `b20-practice-minutes`: it imports `WordPlant` and `gardenEvent`. This change merges first, or both agree on the props in design.md.
