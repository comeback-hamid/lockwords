## 2. Mobile
- [ ] 2.1 Tests first: `__tests__/widget-how-to.test.tsx` (video on iOS, none on Android, the highlight follows the time, a tap on a step seeks, pause, Reduce Motion, the fallback when the video fails). Run them, see them fail.
- [ ] 2.2 Add `expo-video`. Put the video in `assets/widget/lock-screen-ios.mp4` and the step times in `src/widgets/guide-steps.ts`.
- [ ] 2.3 `src/widgets/guide-video.tsx`: the player, the pause button, the highlight, the fallback to `LockPhone`.
- [ ] 2.4 `app/widget-how-to.tsx`: the video on iOS; steps can be tapped.
- [ ] 2.5 Step 2 text in English and the 20 translations.
- [ ] 2.6 Maestro flow `e2e/flows/widget-video-guide.yaml` (area tag `widget`), records `e2e/videos/widget-video-guide.mp4`.
- [ ] 2.7 Jest, typecheck, lint.

## 3. Docs
- [ ] 3.1 `docs/product.md` 7.4, `docs/screens.md`, `docs/roadmap.md`.

## 4. Rollout
- [ ] 4.1 A new native build on Hamid's iPhone; video 1; wait for his yes.
- [ ] 4.2 After his yes: the full tests (Maestro area runs, verifier agent); video 2; his second yes; archive.
