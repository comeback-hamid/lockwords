## Context
The step video (`steps-pip-en.mp4`) is made by the same script as the page pictures: 1280×720, 9 still pictures of 3.2 seconds with a short fade, a pulsing ring, the step number and a big English line. `expo-video` supports picture in picture on iOS (`allowsPictureInPicture`, `startsPictureInPictureAutomatically`, `startPictureInPicture()`), with the config plugin option `supportsPictureInPicture` (adds the `audio` background mode).

## Goals / Non-Goals
**Goals:** the learner sees the steps while doing them outside the app.
**Non-Goals:** a custom floating window; Android.

## Decisions
- **Test on a real iPhone before any build work.** Unknown: does picture in picture show over the lock screen and the lock screen editor? Apple hides some windows when the phone locks. The simulator cannot answer this well. If the window is hidden in the editor, we drop the change: a window that disappears at the key moment is worse than none.
- **Start by a tap, not by leaving the app.** `startsPictureInPictureAutomatically` would start it every time the learner leaves the page. A clear button is less surprising.
- **Landscape, still pictures, English only** (Hamid, 2026-12-05). A wide, short window can sit at the top or the bottom, away from the spot to tap. One English video, not 21 (about 36 MB).
- **Muted video, `audio` background mode.** iOS needs the background mode for picture in picture even when the video is silent. The App Store review may ask why; the answer is picture in picture.

## Risks / Trade-offs
- The main risk (hidden on the lock screen) decides the whole change.
- The `audio` background mode can draw a question in App Store review.
- Picture in picture can be turned off by the learner in iOS Settings; then the button does nothing visible. We hide it when `isPictureInPictureSupported()` is false; we cannot see the Settings switch.
