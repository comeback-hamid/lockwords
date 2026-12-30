## Why
Hamid (2026-12-05) asked for a better guide to the widgets: "a page with both videos. One says lock screen widget, one says home screen widget … no need to list the steps because they're already in the video … the big button for both … when people push that, the picture-in-picture video shows up … and lets the user go to that place."

The lock screen widget is how Lockwords brings people back (`docs/product.md` section 2). Today the how-to page shows a drawn phone and three text steps. The iPhone needs 8 taps for the lock screen widget and 6 for the home screen one, outside our app, and the learner has to remember them. A ScreensDesign look at about 60 vocabulary and widget apps (2026-12-05): about 50 use a drawn phone and text steps, like us. Friends shows the guide video in a small window while the learner does the steps.

Epic: 6 Widgets (`docs/roadmap.md`).

## What Changes
- **The how-to page has two parts on iOS:** "Lock screen widget" and "Home screen widget". Each has its step video and one big button: "Set up lock screen widget" and "Set up home screen widget". No step list: the steps are in the videos.
- **The videos:** landscape, English only (Hamid: "English only"), mostly still, one step at a time with a big step number, a short line and a slow pulsing ring on the spot to tap. Lock screen: 5 steps, 29 s. Home screen: 5 steps, 22 s. They loop, muted. About 1.7 MB and 1.2 MB, in the app.
- **The button starts picture in picture:** the same video moves to a small window and keeps playing. Under the button a line says what to do next: "Press the side button, then hold your lock screen." or "Swipe up to go home, then hold an empty spot." (iOS does not let an app close itself.) Back in the app, the small window closes.
- **A test on Hamid's iPhone comes first:** does the small window stay on the lock screen and in its editor? (The home screen is a normal iOS case.) If iOS hides it there, the lock screen button does not start picture in picture: it says "Watch the video, then press the side button." and the video keeps playing on the page.
- **A widget that is set up** shows a big green box with a tick in place of its video and button: "Lock screen widget is set up" (from `widget-added-check`). Both set up: two green boxes and no video.
- Android keeps today's page (drawn phone and 3 home screen steps). The web has no widgets.

Out of scope: how the app knows a widget is set up (`widget-added-check`), the videos in other languages, Android.

Analytics events: none (no analytics library yet).

Figma: the page has no frame yet. Widget card R1b: https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4014-1391. (open) Hamid draws the page, or says yes to the look on the simulator.

Easy mode: nothing. Other languages: the titles, buttons, lines and green boxes are app text (8 keys in 21 languages). The videos are English for everyone.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `widgets/mobile`: the how-to page on iOS: two videos, two buttons, picture in picture, the green boxes.

## Impact
- **Changed 2026-12-30:** no picture in picture and no `audio` background mode any more (Apple rule 2.5.4); the video plays on the page only.
- App: `app/widget-how-to.tsx`, new `src/widgets/guide-video.tsx` and `src/widgets/widget-done-box.tsx`, `assets/widget/steps-lock-en.mp4`, `assets/widget/steps-home-en.mp4`, 8 text keys in 21 languages.
- New package `expo-video` with picture in picture on (`app.json`; it adds the `audio` background mode iOS asks for). Needs a new native build (TestFlight).
- The videos are made by a script from simulator screenshots: `~/research/lockscreen-words/widget-tutorial/make-steps.py`.
- `docs/product.md` 7.4, `docs/screens.md`, `docs/roadmap.md`.
