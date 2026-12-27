# The paywall and buying Pro

Plan: `openspec/changes/paywall-v3`. Words and prices: `docs/product.md` section 9. Events: `docs/events.md`.

## How it works
1. **The app** shows the paywall (`apps/mobile/src/app/paywall.tsx`). The price, the weekly price and the free days come from the App Store through RevenueCat, never from our texts.
2. **Buying:** the App Store's own sheet. Our user id is the customer id at RevenueCat, also for a guest.
3. **The server decides who has Pro.** It never believes the phone. It asks RevenueCat (`apps/server/src/access/revenuecat.ts`, API v2):
   - right after a purchase or a restore (the app calls `POST /v1/access/refresh`),
   - when RevenueCat calls our webhook (`POST /webhooks/revenuecat`: renewed, cancelled, refunded, moved),
   - when the paid time is over in our table, in case a webhook was lost (at most every 10 minutes).
4. **RevenueCat is down?** Everybody keeps the plan they have.
5. **A guest logs in to an account they had:** the app tells RevenueCat the new id and moves the purchase.

## What the learner can meet
| Case | What shows |
|---|---|
| Free week never used | Step 1, Continue, step 2, "Start my free week" |
| Free week used before (Apple or Google says so) | Step 1 with the yearly price and "Get Lockwords Pro". No "free" anywhere, no step 2 |
| Closed the App Store's sheet | Back on the page, nothing said |
| Offline, failed, not allowed | A short pop-up; nothing is charged by us |
| A parent has to approve | A pop-up; Pro opens when the parent says yes |
| A Google purchase waiting for approval (cash, a parent) | A pop-up; Pro opens when it is paid |
| The web, or a build with no key | "Lockwords Pro is coming soon". No buy button |

The reminder switch on step 2 plans one notification on day 5, on the phone (`src/notifications/trial.ts`).
After the first round the paywall shows once per phone, and only when the server says the learner is limited. So it goes live together with the limits (`FREE_LIMITS`).
The page "Kai uses AI" always comes first: in onboarding, or before the tabs open for a learner who finished onboarding without it. The paywall opens only from inside the tabs, so the two are never on top of each other.

## The keys
| Name | Where | What |
|---|---|---|
| `REVENUECAT_IOS_PUBLIC_KEY` (`appl_…`) | `~/.config/lockwords/secrets.env` | The iPhone app's key. `ios:testflight` and the over-the-air updates put it in the app and stop without it |
| `REVENUECAT_ANDROID_PUBLIC_KEY` (`goog_…`) | `~/.config/lockwords/secrets.env` | The Android app's key (paywall-android, 2026-12-21). `android:release` and the over-the-air updates put it in the app and stop without it |
| `REVENUECAT_SECRET_KEY` (`sk_…`, **API v2**) | GitHub secret | The server reads customers with it. Needs "customer information: read" |
| `REVENUECAT_WEBHOOK_SECRET` (at least 24 letters, made up by us) | GitHub secret, and RevenueCat's webhook page | RevenueCat sends it with every webhook as the `Authorization` header |

Both server secrets or none: with one missing, the deploy leaves both out and nobody becomes Pro.

**Do not run the "Deploy server" workflow before `v2` is merged to `main`.** `.github/workflows/deploy.yml` sets `DEPLOY_BRANCH: main`, and the live server runs from `v2` (2026-12-15): a run would move it back to `main`. Until then the two RevenueCat secrets are added by hand to the live app spec on DigitalOcean, as `RUN_TIME` secrets like in `.do/app.yaml`, and the branch there stays `v2`. Never put their values in git, a chat or a log.

## RevenueCat's settings
- Entitlement `pro` with the product `lockwords_pro_yearly`. The current offering has the package "Annual" with it. (Checked with the API on 2026-12-15.)
- Webhook: `<server>/webhooks/revenuecat`, header `Authorization` = `REVENUECAT_WEBHOOK_SECRET`, production and sandbox.
- Restore behavior: "Transfer to new App User ID".
- PostHog integration: see `docs/events.md`.

## Android (paywall-android, 2026-12-21)
Android buys the same plan through Google Play: the subscription `lockwords_pro_yearly`, base plan `yearly` ($49.99 US, 7 days free for new subscribers). RevenueCat names it `lockwords_pro_yearly:yearly`; the app finds the yearly package by the part before the colon. One store file serves both phones (`src/paywall/revenuecat-native.ts`; `revenuecat.ios.ts` and `revenuecat.android.ts` bring it in; the web's `revenuecat.ts` has none).
- Google shows a free phase only to a learner who may still have it, so on Android the app asks nothing more (Apple needs the eligibility call).
- Step 1 on Android shows a home screen with the widget (Android has no lock screen widget) and the line "Review words on your home screen".
- RevenueCat's Play app (`Lockwords (Play Store)`) has a Google Cloud service account with access in Play Console (`revenuecat`, project `lockwords-515012`), so it can check purchases. Its key ends on 2036-12-24; the file is `~/.config/lockwords/google-play-revenuecat.json`, never in git. Real-time developer notifications (Pub/Sub) are optional.
- Test a purchase with a license tester (Play Console, Settings, License testing) on an internal testing build: no money moves.

## Trying it
- Pages with no store: `EXPO_PUBLIC_FAKE_STORE=trial npm run web -w @lockwords/mobile`, then `/paywall?from=minutes_used`. Also `used` and `offline`. Never in a release build.
- Real buying in the sandbox: a TestFlight build and a sandbox tester. Test subscriptions renew much faster than real ones, and nobody pays.

## The testimonials
Three learners' quotes, each with a round photo and one line: name · country + flag (Hamid, 2026-12-15).
- **The photos are never in git:** they are real people and this repository is public. They live on the Mac in `~/.config/lockwords/testimonials/` as `mina.jpg`, `lucas.jpg`, `sofia.jpg` (JPEG, under 40 KB; another folder: `LOCKWORDS_TESTIMONIALS_DIR`).
- **How they get into the app:** `scripts/testimonial-photos.mjs` reads them, and `ios:testflight` and the over-the-air updates pass them on as `EXPO_PUBLIC_TESTIMONIAL_PHOTOS`. Only the iPhone app takes them. A missing photo: the script says so and the app shows the first letter.
- **Who sees the row:** everyone, since 2026-12-15: development, the `preview` channel and the `production` channel (App Store builds made after that day).
- **Consent:** Hamid said on 2026-12-15 that he has the consent of all three people for **the quote, the photo and the name we show**, also for the display name "Yi-Ting" (the files and text keys still say `mina`). Hamid keeps the proof; it is never put in git.
- **If someone takes it back:** set `TESTIMONIALS_APPROVED` to false in `apps/mobile/src/config/purchases.ts`. That one line hides the row and leaves the photos out for production.
- **A TestFlight build that goes on to the App Store** must be made with `LOCKWORDS_UPDATE_CHANNEL=production`, so it takes the store's updates and not the testers'.
