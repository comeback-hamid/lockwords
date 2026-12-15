## 2. Mobile
- [x] 2.1 Tests first: Step 1 and Step 2 texts, Continue, back, close, the reminder switch, the learner's own words, the small-screen fixed bottom. Run them, see them fail.
- [x] 2.2 Build Step 1 (lock screen with the two hardest words, four lines, testimonials row, fixed bottom).
- [x] 2.3 Build Step 2 (timeline with real dates, reminder switch, fixed bottom). "Start my free week" opens the store sheet through RevenueCat.
- [x] 2.4 Text keys; run the i18n pipeline for all 24 languages; pin the Persian lines in `scripts/i18n/notes.json` `pinned`.
- [x] 2.5 Analytics events (see proposal), added to `docs/events.md`.
- [ ] 2.6 (Not done: no simulator is free for this session and Apple's purchase sheet is outside Maestro; Jest covers the flow with a fake store) Maestro flow with one area tag that records `e2e/videos/paywall-v3.mp4`.

- [x] 2.7 Real buying (2026-12-15): the RevenueCat store, a fake store for development and tests, restore, every failure, the used free week, guest to account, Android left out.

## 2b. Server
- [x] 2b.1 Tests first: what RevenueCat's answer means, the webhook's secret, transfer, RevenueCat down, a lost webhook.
- [x] 2b.2 `src/access/revenuecat.ts` (API v2), `src/access/webhook.ts`, the deploy settings.

## 3. Docs
- [x] 3.1 `docs/screens.md` and `docs/roadmap.md`.

## 4. Rollout
- [ ] 4.1 Full tests after Hamid's first yes.
- [x] 4.2 RevenueCat's offering and keys are there (checked with its API, 2026-12-15). Play products: later.
- [ ] 4.3 The webhook in RevenueCat and the two server secrets in GitHub; deploy.
- [ ] 4.4 A new TestFlight build and a sandbox purchase on a real iPhone.
- [ ] 4.5 The review screenshot in App Store Connect; `FREE_LIMITS`; the testimonials' written OKs; the Terms and Privacy pages (#428).
