## 1. Google Play and RevenueCat (no code)
- [x] 1.1 Subscription `lockwords_pro_yearly`, base plan `yearly` $49.99, 7-day free offer for new subscribers
- [x] 1.2 Google Cloud service account `revenuecat` with Play access (Pub/Sub Editor, Monitoring Viewer); Play app in RevenueCat (`goog_` key in secrets.env). Done 2026-12-27: the key was made on the Mac, Google has only its public half (valid to 2036-12-24), the JSON is in RevenueCat (sent by its API) and in `~/.config/lockwords/google-play-revenuecat.json`. Both organization rules on keys are on again
- [x] 1.3 Product in RevenueCat entitlement `pro` and the "Annual" package of the current offering
- [ ] 1.4 Real-time developer notifications (Pub/Sub topic from RevenueCat)

## 2. App
- [x] 2.1 Failing tests: Android store sells, pending purchase, no key = coming soon, Android step 1 words
- [x] 2.2 Remove the Android exclude in `apps/mobile/package.json`; one store file for both phones; `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`
- [x] 2.3 Android step 1: home screen picture and line 1; `npm run i18n:translate`
- [x] 2.4 Build scripts (`android:release`, which `android:publish` runs, and the updates) pass the Android key and stop without it (`scripts/paywall-android-keys.test.mjs`)

## 3. Check and ship
- [ ] 3.1 Quick check: tests, types, lint; a sandbox purchase with a Play license tester on an Android phone. The paywall opens only for a limited learner: live `FREE_LIMITS=test` with `ios,android` since 2026-12-27; still to do: flag the tester with `npm run access:set -- free`
- [ ] 3.2 Version code 10 to Google Play (review), APK on lockwords.io. On internal testing since 2026-12-27
- [ ] 3.3 Data safety and content rating updated. Done: "Purchase history" saved as a draft in Data safety. Not done: sending it, and the content rating (its form has no draft), both go with version 10 (9 is skipped)
- [x] 3.4 `docs/paywall.md`, `docs/product.md` section 9, `docs/roadmap.md`
