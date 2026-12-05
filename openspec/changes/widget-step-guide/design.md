## Context
The how-to page (`app/widget-how-to.tsx`) has a drawn phone (`LockPhone`) and 3 step keys from `widgetTexts()`. The real steps were recorded on the iOS 26.5 simulator with Lockwords installed. Recording, cut list and the script that makes the step pictures: `~/research/lockscreen-words/widget-tutorial/`.

## Goals / Non-Goals
**Goals:** the learner sees the real screens and the exact spot to tap; the words are in their language; small files; no native change.
**Non-Goals:** a video on the page; words inside the pictures; Android.

## Decisions
- **Still pictures, not a video, on the page** (Hamid's idea). A learner reads at their own speed and can scroll back. No player, no new package, about 400 KB for all 5.
- **The ring is drawn into the picture** at the tap spot, the same ring as in the picture in picture video, so the two look the same.
- **Words stay in the app**, so one picture set serves all 21 app languages. The picture in picture video is English only (Hamid, 2026-12-05), because it cannot show app text.
- **Step 1 and 5 hold more than one tap.** Their picture shows the last tap of the step (Customize; Done); the line names all the taps.

## Risks / Trade-offs
- iOS changes the editor in a later version → pictures look old. Fix: record again and run the script (about 30 minutes).
- The pictures show the English iPhone. A learner whose phone is in another language sees other labels, but the ring shows the place.
