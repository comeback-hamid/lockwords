## How signing in works

| Way | iPhone | Android | Web |
|---|---|---|---|
| Apple | `expo-apple-authentication` → id token → `supabase.auth.linkIdentity({ provider: 'apple', token, nonce })` | Supabase's Apple page in an in-app browser (`linkIdentity` OAuth, back to `lockwords://login-callback`) | Supabase's Apple page (redirect back to the web app) |
| Google | `@react-native-google-signin/google-signin` → id token → `linkIdentity({ provider: 'google', token })` | same package | Supabase's Google page (redirect) |
| Email | `updateUser({ email })` → 6-digit code by mail → `verifyOtp({ type: 'email_change' })` | same | same |

- **Link first, switch only if needed.** The app is always signed in as a guest. It calls `linkIdentity` (or `updateUser` for email). Same user id, so every row on our server stays the learner's.
- **Already used login:** Supabase answers `identity_already_exists` (or "email already registered"). Then the app keeps the guest's token in memory, signs in as the old account (`signInWithIdToken`, or `signInWithOtp` + `verifyOtp({ type: 'email' })` for email), and calls `DELETE /v1/me` with the guest's token, so the empty guest does not stay on the server. If the guest has a plan, the app asks first (proposal, "Second phone").
- **After a switch** the app does what Delete account does on the phone (forget the plan, the round, the hints, the widget's words) but keeps phone settings. Then it reads `/v1/me` and the plan again and opens My plan. Onboarding is skipped when the account has a plan.
- **Log out:** `signOut({ scope: 'local' })`, then the same forgetting, then a new guest, then the welcome screen. The account stays on the server.
- **The after-purchase hook:** `askToSaveAfterPurchase()` saves a flag (`lockwords.saveAsk` in `SECURE_KEYS`). While it is set and the learner is a guest, every app open shows the log in page (from: after_purchase), with "Not now". Signing in clears it.
- **Isolation:** one file `src/auth/login.ts` holds the rules (link, switch, errors) with the three ways passed in, so Jest tests every path without a phone. The native parts sit in `src/auth/ways/apple.ts`, `google.ts`, with `.web.ts` versions.

## Packages (checked on the Expo SDK 58 docs, 2026-12-14)
- `expo-apple-authentication` 58.x: iOS only, config plugin, `ios.usesAppleSignIn: true`.
- Google: the Expo guide names `@react-native-google-signin/google-signin` (2.2M a week) and `react-native-nitro-google-signin`. We take the first, free version, with its config plugin "without Firebase" (`iosUrlScheme`). On Android it uses Google's older sign-in; Google calls it deprecated but it works. Switching to Credential Manager later is a package change only.
- No package for web.
- Both native packages need a **new native build** (TestFlight and APK).

## Delete account with a login
- Server: `DELETE /v1/me` (unchanged path) removes our rows as today, then deletes the Supabase user (admin API, `SUPABASE_SECRET_KEY`).
- Apple: Apple wants the token revoked. The app asks Apple once more (one Face ID tap) to get a fresh `authorizationCode`, and sends it in the body `{ appleCode }`. The server swaps it for a token and calls Apple's revoke. We store no Apple token. If revoke fails, the delete still goes on (logged in Sentry).
- Old apps send no body: same as today.

## Accounts: state on 2026-12-14

| Part | State |
|---|---|
| Supabase: link logins (`manual linking`) | ✅ on (done by this session) |
| Supabase: email code | ✅ 6 digits, 10 minutes, our own text "Your Lockwords code" |
| Supabase: mail through Resend | ✅ set (smtp.resend.com, sender `hello@dailydoses.ai`, 30 mails an hour) — **sends only after the DNS step** |
| Supabase: redirect list | ✅ `lockwords://**`, the web app, localhost |
| Supabase: Apple | ✅ on for iPhone (client id `com.dailydoses.lockwords`). Android and web need the Services ID and key (Hamid) |
| Supabase: Google | ✅ was already on, with the web and iOS client ids |
| Apple App ID: Sign in with Apple | ✅ turned on by API (the next build gets a new profile by itself) |
| Apple Services ID + Sign in with Apple key | ❌ Apple's API cannot make these: Hamid, 2 clicks sets |
| Google Cloud `lockwords-515012`: web + iOS clients | ✅ exist |
| Google Cloud: Android client | ❌ Hamid (package `com.dailydoses.lockwords`, SHA-1 below) |
| Resend domain `dailydoses.ai` | ❌ "not started": 4 DNS records missing. The domain's DNS is at **Namecheap**, not Cloudflare |
| Server secret `SUPABASE_SECRET_KEY` | ✅ saved in `~/.config/lockwords/secrets.env`; the lead adds it to the DigitalOcean app on deploy |

SHA-1 fingerprints (public values): upload key `54:DB:8A:32:0B:0D:4A:22:4F:FF:28:59:36:1E:96:7D:6F:C1:55:6E`, this Mac's debug key `4B:95:F8:10:57:82:93:AA:F4:1C:FA:1A:31:05:A4:96:EC:34:44:3D`. When Play App Signing is on, Google's app signing key needs its own Android client too.

The Apple secret for Supabase's web flow is a token that lasts at most 6 months. A script `scripts/apple-secret.mjs` makes it from the key; `docs/tech-debt.md` gets the date to run it again.

## Risks
- Email goes to spam at first (new domain). Resend with DKIM and SPF helps.
- Apple and Google on Android and web wait on Hamid's clicks. Until then those buttons say "Not ready yet" (kept from today), only on those platforms.
- The guest's id token for the old account: if the app is killed between switch and the guest delete, an empty guest stays on the server. Harmless.
