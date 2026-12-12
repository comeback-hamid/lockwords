# Tasks

15 tasks: build as two PRs from this spec (design.md, Decision 13). **PR A = group 1 (Kai 2.2). PR B = group 2 (word garden), started from A merged.** Groups 3 and 4 run in each PR for its own part. No server group: the server does not change.

## 1. Mobile, part A: Kai 2.2 (PR A)

- [ ] 1.1 Tests first: the spec test expects version 2.2 and the 2.2 numbers; new engine tests for the four renderer fixes (Reduce Motion leaf spring and fade, no replay under Reduce Motion, a prop that leaves fades from its current size); a `kai.tsx` test that a size under 48 draws the avatar head; a `still.ts` test that a mood's still SVG has the pot's book and seed stamp. Run them, see them fail for the expected reason.
- [ ] 1.2 Replace `docs/design/CHARACTER-KAI-V2.html` with `~/Downloads/Lockwords-Kai-Garden.html` (same path) and run `npm run kai:spec`; verify the spec test passes and `git diff --stat` shows only `kai-spec.json` and the guide.
- [ ] 1.3 Port the four renderer fixes into `src/kai/v3/engine.ts`, `kai-figure.tsx` and `kai-prop.tsx`; verify `__tests__/kai-engine.test.ts` and the new tests pass.
- [ ] 1.4 Add the avatar head (guide `avatar`: art, blink, leaf wiggle, press 0.94) under 48 pt in `src/kai/kai.tsx`; verify the welcome mark (28 pt) on the simulator and the test.
- [ ] 1.5 Replace `src/kai/v3/parts.ts` by `src/kai/v3/still.ts` (a mood's still pose from `kai-spec.json` as one SVG); point `scripts/gen-splash.mjs` and `scripts/gen-widget-kai.mjs` at it, run `npm run splash:gen` and `npm run widget:kai`, and look at the new pictures. The splash is a native asset: say in the PR that the next TestFlight build carries it (no new dev build needed for the rest).
- [ ] 1.6 Add the app state `eager` (`src/kai/v3/moods.ts`: the guide's `eager` when it exists, else `cheer`) with a test for both cases. Not done until Hamid delivers: the real `eager` state in the guide (design.md, "Missing from 2.2").
- [ ] 1.7 Quick check: `npm test`, `npm run typecheck`, `npm run lint` in `apps/mobile`; Kai on the simulator next to the guide's playground (idle, hello, thinking, speaking, celebrate, tap), pictures in the PR. Update the `src/kai/` lines of `apps/mobile/CLAUDE.md` (2.2, avatar, `still.ts`).

## 2. Mobile, part B: the word garden (PR B)

- [ ] 2.1 Tests first: `gardenEvent` table tests (plant, water on seed, grow, Hard = water, second miss = back, Too easy = none, jump = none, older server); `WordPlant` tests (still for every stage and the empty pot, a valid event mounts the clip, an event that does not fit draws the still, Reduce Motion draws the still, an event id seen once is not replayed); a test that `garden-spec.json` equals the guide's garden; a test that each `assets/garden/*.svg` has the layers of its still. Run them, see them fail.
- [ ] 2.2 Extend `scripts/gen-kai-spec.mjs` to write `src/garden/garden-spec.json`; copy the 7 still SVGs from the zip into `apps/mobile/assets/garden/` (`full.svg` → `bloom.svg`); extend `npm run icons:v3` to make their PNGs at 1x, 2x, 3x. Verify the spec and SVG tests pass.
- [ ] 2.3 Build `src/garden/word-plant.tsx` (port of the guide's `WordGarden`, props in design.md Decision 3) and `src/garden/event.ts`; verify the tests of 2.1 pass and the web export (`npx expo export -p web`) builds.
- [ ] 2.4 Make `PlantStage` and `PlantRow` wrap `WordPlant` (no `bare`, 20 pt rows, the empty pot for `unseen`), switch every screen of design.md Decision 6 and `src/widgets/plant-files.ts` to the new stills, and remove the soil mound, the unused theme colors and `assets/stages/`. Tests that check the V3 look of the soil mound or `bare` are replaced by tests of the 2.2 rule and listed under `Tests replaced:` in the PR. Verify all Jest tests, typecheck and lint pass.
- [ ] 2.5 `GrowNote` plays the grow clip at 32 pt from `gardenEvent` (time 2.0 s); verify its test and a round on the simulator where a due seed grows. Add a Maestro flow `e2e/flows/garden-plant.yaml` with the one area tag `review` that plants a word and opens its deck page (the empty pot, then the seed), recording `e2e/videos/b20-garden-animations.mp4`; run it alone.
- [ ] 2.6 Tests first, then `DayCounts` (`src/review/day-counts.tsx`): the planted side is `WordPlant` 96 pt with the `plant` event, the watered side `WordPlant` 96 pt with a `water` event on the sprout, each once, no hops, no drop, no watering can; Reduce Motion shows the stills. Item 127's "the water is a drop" test is replaced by the 2.2 rule (listed under `Tests replaced:`). Verify on the simulator on the round card and "All done for today". If draft PR #358 merged meanwhile, remove `plant-water.tsx` and the theme's `plant.*` colors. Not done until Hamid delivers: one-colour lock screen plant stills (the widget keeps the accented full-colour still).
- [ ] 2.7 Quick check: `npm test`, `npm run typecheck`, `npm run lint`; one look on the simulator at 20, 24 and 32 pt in light and dark, with Reduce Motion on and off; pictures in the PR. Tell `b20-practice-minutes` that `WordPlant` and `gardenEvent` are merged.

## 3. Docs

- [ ] 3.1 In each PR: `docs/product.md` (the lines listed in design.md Decision 12 for its part), `apps/mobile/CLAUDE.md` (garden lines: `src/garden/`, `PlantStage`, `GrowNote`), `docs/screens.md` (new Figma node ids), `docs/roadmap.md` status rows; the Figma update of design.md Decision 11 (PR A: Kai component set and avatar; PR B: garden stills, clips frame and every plant frame), with before and after pictures in `~/research/lockscreen-words/v3-figma-2026-12-12/`. Verify `openspec validate --all --strict` and the pre-commit hook rebuild of `docs/*.html`.

## 4. Rollout

- Install on Hamid's iPhone and send video 1 (Kai, then the garden) after each quick check; wait for his yes. No new dev build is needed (no native package); the splash change rides on the next TestFlight build.
- Full tests after Hamid's first yes: all Jest tests, the Maestro flows of the `review`, `decks`, `profile`, `kai`, `onboarding` and `widget` areas on iOS and Android (shared parts changed), `npm run e2e:web`, and a fresh verifier (`/opsx:verify`, `/code-review`). Then video 2.
- Archive the change as the last commit of PR B, after Hamid's second yes.
