# Design

## Context

Hamid gave four sets of files on 2026-12-12 (all in `~/Downloads`). In time order:

| File | Made | What it is | Status |
|---|---|---|---|
| `Garden-Animations-AcUSWm/` (`plant.json`, `water.json`, webp, gif) | 01:00 | Two Lottie clips: plant (1.4 s) and water a seed (1.6 s), 64 units, 60 fps | **Superseded** by the 2.2 garden (17 clips; plant is 1.3 s and water 1.45 s there, and water exists for every stage) |
| `Word-Garden-uV90r4/word-garden.zip` | 01:08 | 17 Lottie clips, webp, png and svg stills, `manifest.json`, README (Flutter) | **Superseded as a player format** by 2.2: same 17 clips, same frame counts (78 / 96 / 87 / 63 at 60 fps), same colors. Its last stage is called `full`; 2.2 calls it `bloom`. Only its `svg/` stills are used (see Decisions). |
| `Kai-2.1-ellpSq/` (`CHARACTER-KAI-V2.html`, `kai-spec.json` 2.1, gif) | 2026-12-12 | Kai 2.1 guide | Kai part is **identical** to 2.2 (checked: `appSpec()` of both gives the same JSON except `version`). Its garden is the old 52-unit soil-patch growth. |
| `Lockwords-Kai-Garden.html` "Kai & the word garden · Lockwords 2.2" | 03:36 | The master handoff: Kai 2.1 + the terracotta word garden, one JSON (`#kai-spec`, version 2.2), a reference renderer, and `WordGarden.tsx` (react-native-svg + Reanimated). It says: "No external image files or animation player are required." | **The source for this change.** |

### What the app has today, and what 2.2 changes

Kai (`apps/mobile/src/kai/v3/`, spec 2.0 from `docs/design/CHARACTER-KAI-V2.html`):
1. **Artwork:** all 12 parts, 3 eye shapes, 2 brows, 7 mouths and all prop drawings are new. The pot now has an open book and a seed stamped into the clay; the shadow is a bit larger; the feet are a new shape.
2. **Face offset:** `poseDefaults.faceDy` is −8 (the face sits 8 units above the old eye and mouth pins). The engine already supports it.
3. **Ambient moves:** new numbers for breathe, slow breathe, blink, sway and the leaf spring.
4. **Face swap:** eyes close 64 ms and open 108 ms (was 70 / 90).
5. **States:** new poses for hello, thinking, listening, speaking, newWord, hardWord, mastered, celebrate; new key frames for tap, yes, gentleNo, cheer, enter, leave, wake, goodnight. Key frames now use `stem`, `eyeDy`, `brows` and `faceDx`, and no longer `sx` / `sy` (the tap is a tuck and pop of the head, the pot stays rigid). The engine already reads all these fields.
6. **Props:** new periods, sizes and positions for sparkles, question, waves, bubble, card, drop, heart, zz.
7. **Renderer fixes in `createKai()`** (2.0 → 2.1): Reduce Motion zeroes the leaf spring; the Reduce Motion fade keeps the pose's alpha; a one-shot does not replay under Reduce Motion; a prop that leaves fades from its current scale and opacity (and one not yet shown is removed at once).
8. **Not changed:** the 240 × 260 box, the 11 pins, the 19 states + hidden, the 39 app mappings, the rest rule, the hooks.
9. **New in the guide, not in the app:** the 32-unit avatar head with its own moves for sizes under 48 pt (the app draws the full figure at 28 pt on the welcome screen).
10. **Widget and splash:** made from `src/kai/v3/parts.ts`, the old Figma export, so they show the old pot.

Garden (`PlantStage`, `Garden`, `GrowNote`, `DayCounts`, the soil mound):
1. **Look:** today a plant stands on a soil patch (PNG from `assets/v3-src`, 52 units) on a cream circle that the app draws (`colors.plantCircle`, dark `#33372a` in dark mode), at 80% of the circle. 2.2: the plant stands in a **terracotta pot**, and the cream circle (`#F1E6C9`) is part of the art, the same in both themes, 64 units.
2. **Not planted:** today a soil mound drawn in code (`colors.soil*`). 2.2: the **empty pot**.
3. **Motion:** today only `GrowNote` (the still plant scales up with a spring). 2.2: 17 clips (plant, 6 water, 5 grow, 5 back), each played once.
4. **Sizes:** today plants go down to 14 pt (deck card) and 16 pt (`PlantRow`), some with no circle (`bare`). 2.2: the full circular badge always, 20 pt is the smallest size it checks.
5. **Stage ids:** both keep 0–5; 2.2 names them seed, sprout, young, bud, flower, bloom, plus `empty`.
6. **Day labels:** the 2.2 stills say seed "new word", sprout "1 day", young "3 days", bud "1 week", flower "1 month", bloom "learned". These are labels only; the server's waits (`docs/product.md` 7.5) do not change.

### What save answers already return

`SwipeResult` (`POST` swipe) has `stage`, `planted`, `known`, `again`. The check answer has `stage`. The round's card has `stage` and `planted` before the save. `GrowNote` already uses this (`grewTo` in `src/review/growth.ts`). That is everything the event needs.

## Goals / Non-Goals

**Goals:** one shared `WordPlant` for every plant; Kai and the garden from one guide file; the app picks the event; no new package.

**Non-Goals:** the end-of-practice cards (`b20-practice-minutes`); replaying events in idle rows (deck page, garden, card); a sound or haptic for the garden; the day-end big pictures in `DayCounts` (open PR #358); the server.

## Decisions

1. **Player: no Lottie.** We port the guide's `WordGarden.tsx` (react-native-svg 15 + Reanimated 4, both in the app). Why: (a) the 2.2 master is the newest file and is written for our stack; it says no animation player is needed; (b) `lottie-react-native` is not in the Expo SDK 58 library list (checked https://docs.expo.dev/versions/v58.0.0/ on 2026-12-12), so `npx expo install` would not pin a tested version; (c) it is a native package: a new dev build for every session, a new TestFlight build and APK, and a separate web player (`@lottiefiles/dotlottie-web` or `lottie-web`); (d) the same vector data then draws the stills, the clips and the widget pictures. Kai and the garden render the same way. The Lottie and WebP files are not copied into the repo.
2. **Files in the repo.**
   - `docs/design/CHARACTER-KAI-V2.html` is replaced by the 2.2 master (same path, so `npm run kai:spec`, its test and every doc link keep working; `appSpec()` reads it unchanged, checked).
   - `npm run kai:spec` also writes `apps/mobile/src/garden/garden-spec.json` (`garden.parts`, `stages`, `empty`, `clips`, `palette.garden`; no texts). The same test compares it with the guide. Kai's JSON stays as it is (version 2.2).
   - `apps/mobile/assets/garden/`: the 7 still SVGs from the zip (`empty`, `seed` … `bloom`, `full.svg` renamed `bloom.svg`) as the source for PNGs, and the PNGs at 1x, 2x, 3x made by `npm run icons:v3` (extended). Only the widget needs PNGs. A test checks that each SVG matches the still drawn from `garden-spec.json` (same layers), so the two never drift.
   - Not copied: the Lottie JSON, WebP, GIFs, `manifest.json`, the Flutter README, and `Garden-Animations-AcUSWm`.
3. **Component.** `apps/mobile/src/garden/word-plant.tsx`: `WordPlant({ stage, unseen?, known?, event?, size = 24, label?, testID? })`, built on the guide's `WordGarden` (same sampler, one linear clock per clip, `key` = clip + event id). `stage` is the number the server sends (0–5), `unseen` draws the empty pot, `known` draws bloom. `event = { id, action, from }` where `from` is a stage number or `'empty'`. Reduce Motion comes from `useReduceMotion()` inside the component (the guide passes it as a prop; we read it once, as Kai does). Jest draws the still (no clip), like Kai.
4. **The event helper.** `gardenEvent(before: { stage, planted?, known? }, after: { stage, planted?, known? }, id)` in `src/garden/event.ts` returns `GardenEvent | null` by the table in the spec. Pure and tested. `grewTo` stays for the note, but reads from the same helper. **The server sends nothing new.** A `planted` that is missing (older server) gives `null` for plant and treats stage 0 as planted for water and grow.
5. **`PlantStage` becomes a thin wrapper over `WordPlant` with no event,** so every screen switches at once. `bare` is removed (the circle is part of the art); `PlantRow` and the chat deck card use 20 pt (the `oneLine` row may still shrink plants to fit, never below 16 pt; this is the only exception and it keeps the circle). The `Soil` drawing and `colors.soil`, `soilLight`, `soilGround`, `plantCircle` leave the theme when nothing uses them. `assets/stages/` and `assets/v3-src/stage-*.svg` are deleted.
6. **Screens that switch to the new stills (no event):** the card front and back (`flashcard.tsx`, the plant and the no-picture plant), the deck page rows (`deck/[id].tsx`), the garden on Decks and Profile (`garden.tsx`), intro card 4 (`onboarding/intro.tsx`), the level page (`level.tsx`), the estimate page (`estimate.tsx`), the swipe demo (`swipe-demo.tsx`), Kai tab word chip and added word (`word-chip.tsx`, `word-add.tsx`), the chat deck card (`deck-card.tsx`), Use it (`use-it/[id].tsx`), the drawn lock phone (`lock-phone.tsx`), the Review widget card (`(tabs)/review.tsx`), and both widgets (`widgets/plant-files.ts`). The big seed in `DayCounts` follows PR #358 (see Questions).
7. **Where events play:** `GrowNote` (grow, 32 pt; its time becomes the clip's 1.6 s + 0.2 s fades = 2.0 s) and the end-of-practice cards of `b20-practice-minutes`, which call `gardenEvent` for each word it lists and pass the result to `WordPlant`. Idle rows never get events (the guide: "Never replay an event when a list row is recycled"). The flashcard does not animate: the card has left by the time the save answers.
8. **Sizes.** The size is the word's line height (the guide). Word rows 24 to 26 pt as today, the card's plant as today (`tokens.plant`), the grow note 32 pt, the end cards 32 pt (proposed to `b20-practice-minutes`), the garden as today, never under 20 pt (Decision 5's one exception).
9. **Reduce Motion:** the destination still at once; a change of the setting during a clip ends it (spec). Kai: the 2.2 renderer rules (spec).
10. **Kai.** Re-run `npm run kai:spec`; port the four renderer fixes into `engine.ts` / `kai-figure.tsx` / `kai-prop.tsx`; add the avatar head under 48 pt (`kai.tsx` picks it by `size`; today only the 28 pt welcome mark is that small). `v3/parts.ts` is replaced by `v3/still.ts`, which draws a state's still pose from `kai-spec.json` as one SVG string; `gen-splash.mjs` and `gen-widget-kai.mjs` use it, and their pictures are made again. The tab bar Kai icon is re-exported from Figma after the Figma update (it is a PNG from Figma today).
11. **Figma (V3 file `r8NCAP58oDg6gIE0vaaFjl`; the build session does it, with the Figma tools):**
    - Page "Kai · character": the Kai component set (Idle 4033:206, Hello 4033:210, Celebrate 4033:214, Thinking 4033:218, Listening 4033:222, Speaking 4033:226, New word 4033:230, Hard word 4033:234, Mastered 4033:238, Sleepy 4033:242) redrawn with the 2.1 parts (import the guide's SVG); the avatar head (Kai avatar 6006:267, Tab/Kai icons 6005:91, 6005:114).
    - The garden stages (4035:353, 4035:360, 4035:368, 4035:378, 4035:390, 6058:1876) and "Garden stage / Unseen" (6118:233) replaced by the 7 SVG stills (64 × 64, the circle included); add a "Garden clips" frame with the 17 clip names and lengths.
    - Foundations 6022:2 (garden stages and Kai poses), and every frame that shows a plant or Kai: intro 4 (6062-7476), O0a mark (6062-5589), R1 (6008-5), R1b (6132-2809), D1 to D4 (6014-4, 6014-354, 6062-8444, 6014-545, 6062-8586, 6059-4490), P1 (6017-4), K2 and K3 (6012-226, 6012-379), W1 to W3b and the Dark page (6062-17750, 6062-17837, 6062-18120, 6062-18258). Instances update by themselves once the components change; detached plants are swapped by hand.
    - Pictures before and after go to `~/research/lockscreen-words/v3-figma-2026-12-12/`.
12. **`docs/product.md` lines to change in the build PR** (not in this spec PR):
    - Line 15 (the guide row): "Kai v2" → "Kai and the word garden, 2.2"; a tap makes his head tuck and pop (not "squash and spring back"); "the garden growth" → "the word garden: 7 stills and 17 clips".
    - Line 105 (plant stages): the plant sits in a terracotta pot on a cream circle; a word not planted yet is an empty pot.
    - Line 173 (lock screen widget): the plant is the 2.2 still.
    - Line 265 (no picture): "shows the mound of ground" → "shows the empty pot".
    - Line 491 (not met yet): the mound of ground → the empty pot (build 20).
    - Line 495 (a word grew): the note plays the grow clip (the sprout is watered, then grows), about 2 seconds.
    - New line after 495: the four events (plant, water, grow, step back), which one plays when, and that idle rows show a still.
    - Line 602 (word levels): add "in a terracotta pot (2.2)".
    - Line 606 (Kai art): the guide is 2.2.
    - Line 267 (day end) only if Hamid answers question 1 with "use the garden clips".
13. **Split.** 13 tasks. Build it as two PRs from this one spec: **PR A "Kai 2.2"** (tasks 1.x) and **PR B "word garden"** (tasks 2.x), in that order; both put the guide file in place, so PR B starts from A merged. `b20-practice-minutes` waits for PR B or uses `WordPlant` props as written here.

## Risks / Trade-offs

- [Many SVG groups per plant in a long word list] → stills are plain `G` groups with fixed transforms (no animated props); only a plant with an event mounts the clock. Check a 40-word deck page on Android `debugOptimized` for scroll speed.
- [The new art at 20 pt may read worse than the old icon] → the guide checks 20 pt; screenshots at 20, 24 and 32 pt go in the PR.
- [Kai's new look changes many test snapshots and Maestro pictures] → no test checks Kai's pixels today except the spec comparison; pictures are reviewed in the PR.
- [PR #358 also changes the day-end pictures] → this change does not touch `day-counts.tsx` beyond what PlantStage already gives it; Hamid decides (question 1).
- [Dark mode: the cream circle is bright on dark paper] → the guide asks for it; dark screenshots in the PR.

## Migration Plan

No data change. Old servers: the helper falls back as in Decision 4. Rollback: revert the PR; no native build is involved.

## Open Questions

None that change the specs. Hamid's questions are in the PR (the day-end pictures of #358).
