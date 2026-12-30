## Context
The how-to page (`app/widget-how-to.tsx`) has a drawn phone (`LockPhone`), 3 step keys and "I set it up". The app has no video player. The two step videos are made by `make-steps.py` from simulator screenshots (iOS 26.5): 1280×720, one still picture per step (3.2 s, a short fade), a pulsing ring, the step number and a big English line. The widget in the screenshots shows "la cuenta / the bill", so no other language is in the videos.

## Goals / Non-Goals
**Goals:** the learner sees the real steps and can keep them on screen while doing them; the page shows only what is left to do.
**Non-Goals:** videos in other languages; a voice; Android.

## Decisions
- **No step list on the page** (Hamid): the steps are in the videos, and a list would make the page long.
- **English only in the videos** (Hamid): a video cannot show app text, and 21 copies would add about 36 MB. The page text is in the app language.
- **Landscape, still pictures** (Hamid: "mostly static", "not too fast"): a picture in picture window has the shape of its video; a wide, short window can sit away from the spot to tap.
- **Changed 2026-12-30 (Hamid): no picture in picture.** Apple rejected build 31 for the `audio` background mode it needs. The next line is the old decision.
- **`expo-video`** with `allowsPictureInPicture` and `startPictureInPicture()` on the tap. Not `startsPictureInPictureAutomatically`: that would start it every time the learner leaves the page.
- **The app does not close itself.** iOS does not allow it, and Apple rejects apps that try. The line under the button says the one move to make.
- **Green box in place of the video**, not next to it (Hamid's first choice): the page shows only what is left.
- **The set up state comes from `widget-added-check`.** Without it (or before it ships) both parts always show their video and button.

## Risks / Trade-offs
- iOS may hide picture in picture on the lock screen. The iPhone test decides; the fallback is in the spec.
- The `audio` background mode, needed for picture in picture, can draw a question in App Store review.
- A new iOS version can change the steps. Fix: new screenshots and run the script (about 30 minutes).
