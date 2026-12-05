## 2. Mobile
- [ ] 2.1 Test on Hamid's iPhone first: a debug build with `expo-video` and picture in picture. Start the lock screen video in the small window, press the side button, hold the lock screen, tap Customize. Record the screen. Write down if the window stays. Do the same for the home screen.
- [ ] 2.2 Tests first: `__tests__/widget-how-to.test.tsx` (two parts on iOS, none on Android, the button starts picture in picture, the line, back in the app, no picture in picture, the green boxes for lock, home and both, unknown, Reduce Motion, a video that fails). Run them, see them fail.
- [ ] 2.3 Add `expo-video` with picture in picture (`app.json`). Put the two videos in `assets/widget/`.
- [ ] 2.4 `guide-video.tsx` (the player, picture in picture, the fallback picture), `widget-done-box.tsx`, the page.
- [ ] 2.5 8 text keys in English and the 20 translations.
- [ ] 2.6 Maestro flow `e2e/flows/widget-guide-page.yaml` (area tag `widget`; checks the parts, buttons and lines), records `e2e/videos/widget-guide-page.mp4`.
- [ ] 2.7 Jest, typecheck, lint.

## 3. Docs
- [ ] 3.1 `docs/product.md` 7.4, `docs/screens.md`, `docs/roadmap.md`.

## 4. Rollout
- [ ] 4.1 A native build on Hamid's iPhone; video 1 (a screen recording of the real phone); wait for his yes.
- [ ] 4.2 After his yes: the full tests (Maestro area runs, verifier agent); video 2; his second yes; archive.
