## Why
Hamid (2026-12-05): "This video is picture in picture when users go to setting." The Friends app on ScreensDesign does this: the guide video keeps playing in a small window while the learner does the steps outside the app, then a button "I added the Widget!".

The hard part of the setup is that the learner must leave the app and remember 8 taps. A small video window that stays on screen while they tap removes that.

Epic: 6 Widgets (`docs/roadmap.md`).

**Big risk:** iOS may hide picture in picture on the lock screen and in the lock screen editor. Then the window is gone just when it is needed. So this change starts with a test on Hamid's iPhone. If the window does not show in the lock screen editor, this change is dropped and the step cards on the page (`widget-step-guide`) stay the guide.

## What Changes
- **A test first on Hamid's iPhone:** start picture in picture from the app, lock the phone, hold the lock screen, open Customize. Does the small window stay? Record the screen.
- If it stays: the how-to page gets a button under the step cards, "Show me while I do it". A tap starts picture in picture with **the step video**: landscape, the same 5 steps as the page, one still picture at a time (3.2 seconds each), a slow pulsing ring on the spot to tap, the step number and a short line in big English text (Hamid, 2026-12-05: "English only"). 29 seconds, 1.7 MB, in a loop. The page says "Now lock your phone and hold the lock screen." Back in the app, picture in picture stops.
- **Why landscape and still:** a picture in picture window has the shape of its video. A tall window would cover the screen the learner is tapping. Hamid asked for "mostly static … not too fast".
- **Why English only:** a video cannot show app text, and 21 language copies would add about 36 MB to the app. The page has the same steps in the learner's language.
- If it does not stay: nothing ships. The roadmap says why.

Builds on `widget-step-guide` (the same steps and pictures). Works with `widget-added-check` (back in the app, the check runs as usual).

Out of scope: Android, the home screen widgets, sound, the video in other languages.

Analytics events: none (no analytics library yet).

Figma: the how-to page has no frame. (open) Hamid draws the button, or says yes to the look on the simulator.

Easy mode: nothing. Other languages: 2 new text keys in 21 languages.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `widgets/mobile`: "Show me while I do it" and picture in picture on the how-to page.

## Impact
- App: new `src/widgets/pip-video.tsx`, `app/widget-how-to.tsx`, `assets/widget/steps-pip-en.mp4` (1.7 MB), 2 text keys in 21 languages.
- New package `expo-video`.
- `app.json`: the `expo-video` plugin with picture in picture and the `audio` background mode iOS asks for. Needs a new native build.
- `docs/product.md` 7.4, `docs/roadmap.md`.
