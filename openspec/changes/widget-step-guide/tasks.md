## 2. Mobile
- [ ] 2.1 Tests first: `__tests__/widget-how-to.test.tsx` (5 cards on iOS in order, the lines in English and Spanish, none on Android, VoiceOver labels). Run them, see them fail.
- [ ] 2.2 Make the 5 pictures with the script (zoomed in, ring on the tap) and put them in `assets/widget/`.
- [ ] 2.3 `src/widgets/step-card.tsx` and the page: the cards on iOS. `how-to.ts`: 5 iOS step keys.
- [ ] 2.4 The 5 lines in English and the 20 translations.
- [ ] 2.5 Maestro flow `e2e/flows/widget-step-guide.yaml` (area tag `widget`), records `e2e/videos/widget-step-guide.mp4`. The old `lock-widgets.yaml` step texts stay true on Android; on iOS a new flow checks the new lines.
- [ ] 2.6 Jest, typecheck, lint.

## 3. Docs
- [ ] 3.1 `docs/product.md` 7.4, `docs/screens.md`, `docs/roadmap.md`.

## 4. Rollout
- [ ] 4.1 A build on Hamid's iPhone; video 1; wait for his yes.
- [ ] 4.2 After his yes: the full tests (Maestro area runs, verifier agent); video 2; his second yes; archive.
