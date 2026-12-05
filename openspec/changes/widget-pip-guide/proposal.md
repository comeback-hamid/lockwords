## Why
Hamid (2026-12-05): "This video is picture in picture when users go to setting." The Friends app on ScreensDesign does this: the guide video keeps playing in a small window while the learner does the steps outside the app, then a button "I added the Widget!".

The hard part of the setup is that the learner must leave the app and remember 8 taps. A small video window that stays on screen while they tap removes that.

Epic: 6 Widgets (`docs/roadmap.md`).

**Big risk:** iOS may hide picture in picture on the lock screen and in the lock screen editor. Then the window is gone just when it is needed. So this change starts with a test on Hamid's iPhone. If the window does not show in the lock screen editor, this change is dropped and the video on the page (`widget-video-guide`) stays the guide.

## What Changes
- **A test first on Hamid's iPhone:** start picture in picture from the app, lock the phone, hold the lock screen, open Customize. Does the small window stay? Record the screen.
- If it stays: the how-to page gets a button under the video, "Show me while I do it". A tap starts picture in picture with the same video and tells the learner "Now lock your phone and hold the lock screen." The video window loops until the learner closes it or comes back to the app. Back in the app, picture in picture stops.
- If it does not stay: nothing ships. The roadmap says why.

Builds on `widget-video-guide` (the player and the video). Works with `widget-added-check` (back in the app, the check runs as usual).

Out of scope: Android, the home screen widgets, sound.

Analytics events: none (no analytics library yet).

Figma: the how-to page has no frame. (open) Hamid draws the button, or says yes to the look on the simulator.

Easy mode: nothing. Other languages: 2 new text keys in 21 languages.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `widgets/mobile`: "Show me while I do it" and picture in picture on the how-to page.

## Impact
- App: `src/widgets/guide-video.tsx` (picture in picture on), `app/widget-how-to.tsx`, 2 text keys in 21 languages.
- `app.json`: the `expo-video` plugin with picture in picture and the `audio` background mode iOS asks for. Needs a new native build.
- `docs/product.md` 7.4, `docs/roadmap.md`.
