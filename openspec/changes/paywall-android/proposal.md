## Why
Hamid, 2026-12-21: "turn it on for android". Lockwords is live on Google Play since 2026-12-20, and Hamid wants to run Google Play ads. Today Android sells nothing ("Lockwords Pro is coming soon"), so ads would buy free users only and we could not tell if they pay back.

Epic: free vs Pro and the paywall (`docs/product.md` section 9; `openspec/changes/paywall-v3`).

## What Changes
- **Android buys Pro through Google Play**, with the same RevenueCat setup as the iPhone: the same access `pro`, the same yearly plan, the same 7-day free week, the same paywall pages and the same server. The server already asks RevenueCat and does not care which store sold it.
- **Google Play product:** subscription `lockwords_pro_yearly`, base plan `yearly` (1 year, auto-renew), price **$49.99** in the US (Google sets the other countries from it, like Apple), offer: **7 days free** for new subscribers only. Added to RevenueCat's `pro` and the current offering's "Annual" package.
- **The app:** the Android build includes `react-native-purchases` again (it was left out in `package.json`). One store file for both phones, with the right key per platform (`goog_…` on Android, `appl_…` on iPhone). The web keeps "coming soon".
- **Android words and picture on step 1 (needs Hamid's OK):** Android has no lock screen widget, and our rule says no text promises a place the platform lacks. So on Android:
  - the phone picture shows the **home screen** with the Lockwords widget, not a lock screen;
  - line 1 says **"Review words on your home screen"** (Persian: «کلمه‌ها رو روی صفحهٔ اصلی مرور کن»), translated by the normal pipeline.
  - Everything else is the same as the iPhone.
- **Free week used before:** Google, like Apple, gives it once; such a learner sees the yearly price and "Get Lockwords Pro".
- **Restore:** "Restore" asks Google Play. A purchase waiting for a parent or a slow payment ("pending") gets the same pop-up as Apple's "Ask to Buy".
- **Keys:** `REVENUECAT_ANDROID_PUBLIC_KEY` (`goog_…`) in `~/.config/lockwords/secrets.env`; the Android release build, the APK on lockwords.io and the over-the-air updates put it in the app.
- **A new native Android build** (version codes 8 and 10 for internal testing, 10 for the store) is needed, because the library is native. It goes to Google Play with a store review, and a new APK goes on lockwords.io.
- **Store forms:** Data safety gets "Purchase history" (collected, for app functions, not shared); the content rating questionnaire says the app sells digital goods. Both are true answers.

When learners meet the paywall does not change: once after the first round, and only when the server says the learner is limited (`FREE_LIMITS`). The "Try Pro" links work at once.

Out of scope: monthly or weekly plans, other prices per country, Google Play's own promo codes, the web.

Analytics: the same paywall events as the iPhone (`docs/events.md`), with `platform` = android.
