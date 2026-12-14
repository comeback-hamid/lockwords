## Why
Hamid approved the final paywall words on 2026-12-14 ("Yes, final"). The old paywall (two plans, "LOCKWORDS PRO", "Keep your words growing") no longer matches the product: one yearly plan with a 7-day free trial, the learner's own hard words on a lock screen, real testimonials, and a separate screen that explains the free week. Hamid also decided what stays free: **the widget is free for everyone**, and free users get **4 practice minutes a day**.

Epic: free vs Pro and the paywall (`docs/product.md` section 9; `docs/roadmap.md`).

## What Changes
- **Two screens, in this order.** Step 1 (what you get) → Continue → Step 2 (how the free week works) → "Start my free week" opens the store's purchase sheet. The X on either screen closes the paywall and the learner stays on the free plan.
- **Step 1:** an iPhone lock screen with the learner's **two hardest words** from their first round (the big lock-screen widget style), the headline, four lines with check marks, three testimonials in a row that scrolls sideways (Mina, Lucas, Sofia, with photos), "7 days free, then $49.99 a year", Continue, Restore · Terms · Privacy.
- **Step 2:** headline, a three-step timeline (Today, day 5 with its date, day 7 with its date), the "Remind me before it ends" switch (on at first), "No payment now", the price line with the weekly price, "Start my free week", Restore · Terms · Privacy.
- **Small screens** (iPhone SE, mini): the page scrolls; the price, the button and the links stay fixed at the bottom.
- **Final words** (English, and Persian pinned from gpt-6.2-astra; a second check by Claude Fable is still to run):

| Spot | English | Persian |
|---|---|---|
| Step 1 headline | Let's make these words stick | بیا کاری کنیم این کلمه‌ها یادت بمونن |
| Line 1 | Review words from your lock screen, without opening the app | کلمه‌ها رو از همون صفحه‌ی قفل مرور کن، بدون اینکه برنامه رو باز کنی |
| Line 2 | A plan designed just for you | یه برنامه که فقط برای تو چیدیم |
| Line 3 | Learn words you'll really use | کلمه‌هایی یاد بگیر که واقعاً به کارت میان |
| Line 4 | Review with flashcards, without the flashcard hassle | با فلش‌کارت مرور کن، بدون دردسرهای فلش‌کارت |
| Small line | 7 days free, then $49.99 a year | 7 روز رایگان، بعدش سالی $49.99 |
| Step 1 button | Continue | ادامه |
| Step 2 headline | We'll remind you before your trial ends | قبل از اینکه دوره‌ی رایگانت تموم شه، بهت یادآوری می‌کنیم |
| Today | Everything opens. Practice as much as you like. | همه‌چی باز می‌شه. هر چقدر دلت می‌خواد تمرین کن. |
| Day 5 | We'll remind you. No surprises. | از قبل بهت یادآوری می‌کنیم که غافلگیر نشی. |
| Day 7 | Your year starts: $49.99. Cancel any time before, in one tap. | اشتراک سالانه‌ت با $49.99 شروع می‌شه. قبلش هر وقت خواستی، با یه ضربه لغوش کن. |
| Switch | Remind me before it ends | قبل از اینکه تموم شه، یادم بنداز |
| Step 2 button | Start my free week | هفته‌ی رایگانم رو شروع کنم |

- The price always comes from the store (RevenueCat), never from the text: "$49.99" above is the US price.
- Testimonials: real quotes from `~/Downloads/testimonials-standalone.html` (Hamid, 2026-12-14). Before launch, each person's written OK to use name and photo is needed.

Out of scope: connecting RevenueCat and the store products (Hamid's setup day); the 4-minute free limit itself (its own change); A/B versions of the paywall; other languages' translations beyond running the normal pipeline.

Analytics events: `paywall_step_viewed` (step 1 or 2), `paywall_continue_tapped`, `paywall_trial_tapped`, `paywall_closed` (step), `paywall_reminder_toggled` (on/off). Names to be checked against `docs/events.md` before building.

Figma (V3 file `r8NCAP58oDg6gIE0vaaFjl`, page 1 · Onboarding): Step 1 `6165:4405`, Step 1 small `6166:4417`, Step 2 `6163:4438`, Step 2 small `6188:4429`.

Easy mode: nothing. Other languages: all 24 through the i18n pipeline; the Persian lines above are pinned in `scripts/i18n/notes.json` `pinned`.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `paywall/mobile`: the trial reminder and the paywall are replaced by Step 1 and Step 2.

## Impact
- App: `apps/mobile/src/app/intro/paywall.tsx` and the trial reminder screen, text keys, `scripts/i18n/notes.json`.
- Docs: `docs/product.md` section 9, `docs/screens.md`, `docs/events.md`, `docs/roadmap.md`.
