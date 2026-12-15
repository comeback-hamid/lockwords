## Why
Hamid approved the final paywall words on 2026-12-14 ("Yes, final"). The old paywall (two plans, "LOCKWORDS PRO", "Keep your words growing") no longer matches the product: one yearly plan with a 7-day free trial, the learner's own hard words on a lock screen, real testimonials, and a separate screen that explains the free week. Hamid also decided what stays free: **the widget is free for everyone**, and free users get **4 practice minutes a day**.

Epic: free vs Pro and the paywall (`docs/product.md` section 9; `docs/roadmap.md`).

## What Changes
- **Two screens, in this order.** Step 1 (what you get) → Continue → Step 2 (how the free week works) → "Start my free week" opens the store's purchase sheet. The X on either screen closes the paywall and the learner stays on the free plan.
- **Step 1:** an iPhone lock screen with the learner's **two hardest words** from their first round (the big lock-screen widget style), the headline, four lines with check marks, three testimonials in a row that scrolls sideways (Yi-Ting, Lucas, Sofia: photo, name, country and flag), "7 days free, then $49.99 a year", Continue, Restore · Terms · Privacy.
- **Step 2:** headline, a three-step timeline (Today, day 5 with its date, day 7 with its date), the "Remind me before it ends" switch (on at first), "No payment now", the price line with the weekly price, "Start my free week", Restore · Terms · Privacy.
- **Small screens** (iPhone SE, mini): the page scrolls; the price, the button and the links stay fixed at the bottom.
- **Final words** (English, and Persian pinned: written by gpt-6.2-astra, checked by Claude Fable; Step 1 lines shortened by Hamid, 2026-12-14, "Picks OK"):

| Spot | English | Persian |
|---|---|---|
| Step 1 headline | Let's make these words stick | بیا کاری کنیم این کلمه‌ها یادت بمونن |
| Line 1 | Review words on your lock screen | کلمه‌ها رو روی صفحهٔ قفل مرور کن |
| Line 2 | A plan designed just for you | یه برنامه فقط برای تو |
| Line 3 | Learn words you'll really use | کلمه‌هایی یاد بگیر که به کارت میان |
| Line 4 | Review right before you forget | درست قبل از اینکه یادت بره، مرور کن |
| Small line | 7 days free, then $49.99 a year | 7 روز رایگان، بعدش سالی $49.99 |
| Step 1 button | Continue | ادامه |
| Step 2 headline | We'll remind you before your trial ends | قبل از اینکه دوره‌ی رایگانت تموم شه، بهت یادآوری می‌کنیم |
| Today | Everything opens. Practice as much as you like. | همه‌چی باز می‌شه. هر چقدر دلت می‌خواد تمرین کن. |
| Day 5 | We'll remind you. No surprises. | از قبل بهت یادآوری می‌کنیم که غافلگیر نشی. |
| Day 7 | Your year starts: $49.99. Cancel any time before, in one tap. | اشتراک یک‌ساله‌ت شروع می‌شه: $49.99. قبلش هر وقت خواستی، با یه کلیک لغوش کن. |
| Switch | Remind me before it ends | قبل از اینکه تموم شه، یادم بنداز |
| Step 2 button | Start my free week | هفته‌ی رایگانم رو شروع کنم |

- The price always comes from the store (RevenueCat), never from the text: "$49.99" above is the US price.
- Testimonials: real quotes from `~/Downloads/testimonials-standalone.html` (Hamid, 2026-12-14). Under each quote only name · country + flag (Hamid, 2026-12-15: "learning …" did not fit). "Yi-Ting" is a display name Hamid chose on 2026-12-15 (it was "Mina"; the quote and the photo are the same). The photos are never in this public repository; the build adds them, and without one the first letter shows. Before launch each person's written OK is needed for the quote, the photo and the name shown; until then a build for real users leaves the row out.

- **Real buying (Hamid, 2026-12-15: "yes, paywall should be real now").** The iPhone buys through RevenueCat (`react-native-purchases`), one access, `pro`. The server learns who has Pro from RevenueCat itself (a webhook with a secret, and its own read), never from the phone. Restore, cancelled, failed, offline and "waiting for a parent" each have their answer. Android and the web have no products: "coming soon" stays there, with no buy button. How it works: `docs/paywall.md`.
- **The free week was used before:** Apple gives it once. Such a learner sees only "<yearly price> a year" and "Get Lockwords Pro", no step 2 and no "free". (New words, Hamid has not seen them yet.)
- **When it opens by itself:** once per phone after the first round, and only when the server says the learner is limited. So the paywall and the limits go live together.

Out of scope: the 4-minute free limit itself (its own change); A/B versions of the paywall; other languages' translations beyond running the normal pipeline.

Analytics events: the list in `docs/events.md`, "The paywall" (names agreed with the PostHog work, 2026-12-15).

Figma (V3 file `r8NCAP58oDg6gIE0vaaFjl`, page 1 · Onboarding): Step 1 `6165:4405`, Step 1 small `6166:4417`, Step 2 `6163:4438`, Step 2 small `6188:4429`.

Easy mode: nothing. Other languages: all 24 through the i18n pipeline; the Persian lines above are pinned in `scripts/i18n/notes.json` `pinned`.

## Capabilities
### New Capabilities
- `paywall/server`: the server reads who has Pro from RevenueCat.
### Modified Capabilities
- `paywall/mobile`: the trial reminder and the paywall are replaced by Step 1 and Step 2.

## Impact
- App: new page `apps/mobile/src/app/paywall.tsx`, `src/paywall/`; the V1 pages `intro/paywall.tsx` and `intro/trial.tsx` go; text keys, `scripts/i18n/notes.json`. The RevenueCat library is native code, so it needs a new build: an over-the-air update cannot bring it.
- Server: `src/access/revenuecat.ts`, `src/access/webhook.ts`, two secrets in the deploy.
- Docs: `docs/product.md` section 9, `docs/screens.md`, `docs/events.md`, `docs/roadmap.md`.
