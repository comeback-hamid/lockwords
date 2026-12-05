## Why
Hamid (2026-12-05): "For teaching people how to set up the widgets … especially on iPhone, I believe it's a good idea to have a better tutorial … showing them a video."

The lock screen widget is how Lockwords brings people back (`docs/product.md` section 2: "The widget brings people in"). Today the how-to page shows a drawn phone and three text steps. The iPhone's lock screen editor has 8 taps, and two of them are hard to find (the "Add Widgets" box under the clock, and closing the list before Done).

A ScreensDesign look at about 60 vocabulary and widget apps (2026-12-05): about 50 use a drawn phone and 2 to 4 text steps, like us. The apps that teach best show a short video of the real steps: Widgetsmith and InstantTranslator play it on the page, Dumb Phone has "Watch video". None of them shows where to tap on the video.

Epic: 6 Widgets (`docs/roadmap.md`).

## What Changes
- The how-to page shows a short silent video of the real iPhone steps at the top, in place of the drawn phone. It plays by itself, in a loop, with no sound. A circle marks each tap. The video is recorded on iOS 26 and ships inside the app (about 1.8 MB, 30 seconds).
- The three step texts stay under the video, in the learner's app language. The step that the video shows right now is highlighted. A tap on a step jumps the video to that step.
- A pause button on the video. The video does not play when the phone asks for less motion (Reduce Motion): it shows the first frame and the steps.
- Step 2 gets clearer text, to match iOS 26: "Tap Add Widgets under the clock." (20 translations).
- Android keeps today's page (drawn phone and steps): it has no lock screen widget, and this video is iPhone only.

Out of scope: the automatic check that the widget was added (`widget-added-check`), picture in picture (`widget-pip-guide`), a video for the home screen widgets, a voice-over, onboarding.

Analytics events: none (the app has no analytics library yet; `docs/events.md` is empty).

Figma: the how-to page has no frame yet. Widget card R1b: https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4014-1391. (open) Hamid draws the page with the video in Figma, or says yes to the look on the simulator.

Easy mode: nothing. Other languages: the video has no words, so it works for every app language. Only the step texts are translated.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `widgets/mobile`: the how-to page shows the video and highlights the step it shows.

## Impact
- App: `app/widget-how-to.tsx`, new `src/widgets/guide-video.tsx` and `src/widgets/guide-steps.ts` (the time where each step starts), `assets/widget/lock-screen-ios.mp4`, one changed text key in 21 languages.
- New package `expo-video`. It needs a new native build (TestFlight).
- `docs/product.md` 7.4, `docs/screens.md` (the page), `docs/roadmap.md`.
