## Why
Hamid, 2026-12-14: "We don't have login. We have to add it to the app at the right point." Then: all three ways now (Apple, Google, email code) in this build.

Today every learner is a silent guest. A guest who deletes the app or changes phone loses the plan, the words and the garden. The log in page (Figma P3 and O0-L) is built, but its three buttons do nothing and it is hidden (`features.logIn = false`).

Epic: 8. Accounts (`docs/roadmap.md`, `docs/product.md` section 8).

## What Changes
- **Three ways in, on iPhone, Android and the web:** Sign in with Apple, Google, and a 6-digit email code. The log in page wires its three buttons; its text and look stay as Figma P3 / O0-L.
- **Signing in keeps the guest's data.** The app links the new login to the guest it already is (same user id). Nothing is copied, nothing is lost.
- **Second phone or after a reinstall:** the learner signs in and gets their plan, words, progress and garden back. The guest of that phone is dropped (see "Second phone" below).
- **"I already have an account"** on the welcome screen opens the log in page (it does today) and now works: after sign-in the learner skips onboarding and lands on their plan.
- **Profile:** the "Save your progress" row comes back (`features.logIn` on). Signed in, the row shows the email or "Apple" / "Google". A new **Log out** row for signed-in learners.
- **Delete account** also removes the login at Supabase, and for an Apple login revokes Apple's token (Apple's rule).
- **A hook for the paywall:** `askToSaveAfterPurchase()`. The paywall session calls it after a purchase; then the app asks to sign in at every open until done (product.md 8).
- **A kind daily pop-up (decided, Hamid 2026-12-14):** a guest who has not logged in sees, from their 2nd day of practice on, a kind pop-up once a day, in Kai's friendly voice (a pop-up, not a chat line): log in to save your progress. **Log in** opens the log in page; **Not now** closes it until tomorrow. It stops once they log in.

### Second phone (exact rule)
1. Phone B has its own guest (made at first open). The learner taps "I already have an account" (or Profile → Save your progress) and signs in with a login that already belongs to account A.
2. If guest B has **no plan yet**: the app switches to A at once. Guest B is deleted on the server.
3. If guest B **has a plan** (they did onboarding on this phone): one question first: "This login already has its own progress. Use it? The plan on this phone will be removed." **Use my saved progress** / **Cancel**. On yes: switch to A, delete guest B on the server. No merge of the two (Q3).
4. Phone-only settings (app language, reminder time, practice minutes) stay as they are on phone B.

### Google when Google cannot be reached (Iran, VPN off)
Supabase works there; Google is blocked. The Google button stays. A tap that cannot reach Google within 10 seconds, or fails with a network error, shows: "Google can't be reached right now. Try Apple or email." Nothing changes, the learner stays a guest. Email codes go through Supabase and Resend, which work without a VPN.

### Out of scope
- The paywall, RevenueCat and free limits (another session). Only the hook is built here.
- Merging two accounts' progress.
- Changing the login email, or adding a second way to an account (Apple + Google on one account).
- A new look. If any screen look changes, it goes to Figma V3 first and Hamid approves it.

### Analytics events (docs/events.md; no emails, no names, no tokens)
- `login_page_shown` { from: welcome | profile | after_purchase | daily_ask }
- `login_started` { method: apple | google | email }
- `login_done` { method, result: linked | switched }
- `login_failed` { method, reason: cancelled | network | code_wrong | code_expired | other }
- `login_ask_shown` { from: after_purchase | daily_ask }
- `logged_out`

### Figma
- Log in from Profile, P3: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-15934
- Log in from welcome, O0-L: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-5666
- New, drawn 2026-12-14 in V3 (page "5 · Profile and widgets", row "Log in · new screens"), waiting for Hamid's OK:
  - P3e email: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6174-1699
  - P3f type the code: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6174-1730
  - P3g use your saved progress?: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6174-1767
  - LA daily pop-up: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6174-1851
  - P1b Profile logged in (Saved · Apple, Log out): https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6174-2042
  - Pictures: `~/research/lockscreen-words/login-2026-12-14/`

### Easy mode and other languages
- Easy mode: nothing.
- Other languages: every new text is translated (`npm run i18n:translate`). The email itself is English for now (Supabase sends one template for all; Q4).

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `account/mobile`: sign in with Apple, Google or email code; second phone; log out; the after-purchase hook.
- `account/server`: Delete account also removes the login and revokes Apple.

## Impact
- **Server (first PR):** `DELETE /v1/me` also deletes the Supabase login (new secret `SUPABASE_SECRET_KEY`) and, given an Apple code, revokes the Apple token (new secrets `APPLE_SIGNIN_KEY_ID`, `APPLE_SIGNIN_KEY`, `APPLE_SERVICES_ID`). Old apps keep working: the body is optional.
- **App (second PR):** `src/auth/` (link, switch, log out, email code), `login.tsx`, a new `login/email.tsx`, `profile.tsx`, `config/features.ts`, `app.json` (Apple and Google config plugins).
- **New native packages, so a new native build:** `expo-apple-authentication` (iOS), `@react-native-google-signin/google-signin` (iOS and Android, the free version). Web needs no package (Supabase's own redirect). Android Apple uses `expo-web-browser`, already in the app.
- **Accounts:** Supabase auth settings (done 2026-12-14), Apple, Google Cloud, Resend DNS (see design.md).
- Docs: `docs/product.md` 8, `docs/events.md`, `docs/roadmap.md`, `docs/tech-debt.md`.

## Questions for Hamid: all answered yes (Hamid, 2026-12-14: "Yes, build it all", plan and the 5 new screens)
1. ~~Kai's gentle ask~~ **Decided by Hamid (2026-12-14):** a kind pop-up once a day from the 2nd practice day, until the learner logs in (see What Changes).
2. **Look:** the log in page keeps Figma P3 / O0-L text and look (**Hamid: yes, 2026-12-14**). The 4 new small screens (email + code, "Use my saved progress?", Log out row, the daily pop-up) → **Drawn now (links above): OK the pictures, then I build.**
3. **Second phone with its own plan:** no merge; ask once, then the phone's plan is removed and the saved account comes back. → **Yes.**
4. **The email:** English only for now ("Your Lockwords code: 123456"). → **Yes**; other languages later.
5. **Apple on Android and web:** show it there too (needs your 2 Apple clicks). → **Yes**, so an iPhone learner can log in on any device.
