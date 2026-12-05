## 2. Mobile
- [ ] 2.1 Test on Hamid's iPhone first (a debug build with `expo-video` and picture in picture on, playing `steps-pip-en.mp4`): start it, lock the phone, hold the lock screen, tap Customize, add the widget. Record the screen. If the window is hidden in the editor: stop, write "Not done: picture in picture, iOS hides it on the lock screen" in the roadmap, close this change.
- [ ] 2.2 Tests first: `__tests__/widget-pip.test.tsx` (button on iOS when supported, none on Android or when not supported, start, stop on return, a failed start shows no error). Run them, see them fail.
- [ ] 2.3 `app.json`: `expo-video` plugin with picture in picture. `pip-video.tsx`: start and stop; the video in `assets/widget/`. How-to page: the button and the line. 2 text keys in 21 languages.
- [ ] 2.4 Maestro flow `e2e/flows/widget-pip-guide.yaml` (area tag `widget`; checks the button and the line only), records `e2e/videos/widget-pip-guide.mp4`.
- [ ] 2.5 Jest, typecheck, lint.

## 3. Docs
- [ ] 3.1 `docs/product.md` 7.4, `docs/roadmap.md`.

## 4. Rollout
- [ ] 4.1 Native build on Hamid's iPhone; video 1 (a screen recording of the real phone); wait for his yes.
- [ ] 4.2 After his yes: the full tests; video 2; his second yes; archive.
