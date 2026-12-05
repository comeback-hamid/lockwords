## Why
Hamid (2026-12-05): "For teaching people how to set up the widgets … especially on iPhone, I believe it's a good idea to have a better tutorial." Then: "in the tutorial page, we can have a picture, step 1, step 2, step 3 … with a picture and description."

The lock screen widget is how Lockwords brings people back (`docs/product.md` section 2: "The widget brings people in"). Today the how-to page shows a drawn phone and three text steps. The iPhone's lock screen editor needs 8 taps, and two are hard to find (the "Add Widgets" box under the clock, and closing the list before Done).

A ScreensDesign look at about 60 vocabulary and widget apps (2026-12-05): about 50 use a drawn phone and 2 to 4 text steps, like us. The ones that teach best show the real screens. None marks the exact spot to tap.

Epic: 6 Widgets (`docs/roadmap.md`).

## What Changes
- On iOS the how-to page shows **5 step cards** in place of the drawn phone and the 3 steps. Each card has a big step number, a picture of the real iPhone screen zoomed in on that step, a ring on the exact spot to tap, and one short line in the learner's app language:
  1. Hold your lock screen, then tap Customize.
  2. Tap Add Widgets.
  3. Tap Lockwords.
  4. Tap the widget.
  5. Tap the X, tap above the list, then tap Done.
- The pictures are made from one recording on the iOS 26 simulator. They have no words of our own, so one set works for every app language.
- Android keeps today's page (drawn phone and 3 home screen steps).

Out of scope: the automatic check (`widget-added-check`), picture in picture (`widget-pip-guide`, which uses the same steps as an English video), the home screen widgets, onboarding.

Analytics events: none (the app has no analytics library yet; `docs/events.md` is empty).

Figma: the how-to page has no frame yet. Widget card R1b: https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4014-1391. (open) Hamid draws the page, or says yes to the look on the simulator.

Easy mode: nothing. Other languages: 5 step lines in 21 languages (3 old step keys are replaced on iOS).

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `widgets/mobile`: the iOS how-to page shows 5 step cards.

## Impact
- App: `app/widget-how-to.tsx`, new `src/widgets/step-card.tsx`, `src/widgets/how-to.ts` (5 iOS step keys), 5 pictures in `assets/widget/` (about 80 KB each), 5 text keys in 21 languages.
- No new package and no native change: it can ship in a normal build.
- `docs/product.md` 7.4, `docs/screens.md` (the page), `docs/roadmap.md`.
