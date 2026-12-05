## Context
The how-to page (`app/widget-how-to.tsx`) has a drawn phone (`LockPhone`) and three step keys from `widgetTexts()`. The app has no video player. The video was recorded on the iOS 26.5 simulator with Lockwords installed (`xcrun simctl io recordVideo`), cut to 30 seconds, with a circle drawn at each tap. Source and cut list: `~/research/lockscreen-words/widget-tutorial/`.

## Goals / Non-Goals
**Goals:** a learner sees the real taps; the steps stay readable in their language; small file; works with no connection.
**Non-Goals:** a voice; words burned into the video; a video for Android or the home screen.

## Decisions
- **No words in the video.** The step texts live in the app, so one video serves 21 app languages. Text in the video would need 21 videos.
- **Ship the file in the app, not from the server.** 1.8 MB; no loading, works offline, no server change. A new video means a new build, which is fine: iOS changes this screen about once a year.
- **`expo-video`** (Expo's player): loop, muted, `currentTime` events to move the highlight, `seekBy`/`currentTime` for a tap on a step. It also gives picture in picture later (`widget-pip-guide`).
- **Step start times live in one small table** (`guide-steps.ts`, for example 0 s, 6.5 s, 13 s) next to the video file. A new video changes only that table.
- **Reduce Motion:** read with `AccessibilityInfo.isReduceMotionEnabled()`; no autoplay then.
- **Dark text circle, not a hand:** the tap circle is white with a dark ring, so it shows on light and dark wallpapers.

## Risks / Trade-offs
- iOS changes the editor in a future version → the video looks old. Fix: record again (about 30 minutes) and change the time table.
- The simulator wallpaper is not the learner's own. Fine: the steps are the same.
- A new package means a new native build before Hamid can see it on his iPhone.
