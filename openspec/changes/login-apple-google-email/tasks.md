Two PRs into `v2`: the server first, then the app.

## 1. Server
- [x] 1.1 Tests first: `DELETE /v1/me` deletes the Supabase login; with `appleCode` it swaps and revokes; Apple down still `204`; no body as before. Run them, see them fail.
- [x] 1.2 `src/profile/login-remover.ts` (Supabase admin delete, Apple swap + revoke), new optional env `SUPABASE_SECRET_KEY`, `APPLE_TEAM_ID`, `APPLE_SIGNIN_KEY_ID`, `APPLE_SIGNIN_KEY` (`APPLE_CLIENT_ID` defaults to the bundle id); `npm run openapi`, `npm run api:gen`. Server tests, typecheck, lint. Checked live on Supabase cloud: a test guest was made and the remover deleted it (admin read 200 before, 404 after).
- [ ] 1.3 Not done: Apple revoke against the real Apple, the Sign in with Apple key is not made yet (Hamid).

## 2. Mobile
- [x] 2.1 Tests first: `__tests__/login-rules.test.ts`, `save-ask-rule.test.ts`, `login-screens.test.tsx` (link, already-used login → switch, ask when the guest has a plan, cancel, Google not reachable in 10 s, wrong code, log out, the after-purchase flag, the daily pop-up rule: day 1 no, day 2 yes, twice the same day no, logged in no). Run them, see them fail.
- [x] 2.2 `npx expo install expo-apple-authentication @react-native-google-signin/google-signin`; config plugins in `app.json` (`usesAppleSignIn`, Google `iosUrlScheme`); Jest stand-ins.
- [x] 2.3 `src/auth/login.ts` (the rules) and `src/auth/ways/native.ts` + `native.web.ts`; Apple and Google through Supabase's page in `src/auth/redirect.ts` (web; Apple on Android, off until Hamid's Services ID); `forgetThisPhone()` taken out of `delete-account.ts` and shared with switch and log out.
- [x] 2.4 `login.tsx` wired; new `login-email.tsx` (email, then the code); the "Use my saved progress?" question; Profile rows (Save your progress, Log out); `features.logIn` on.
- [x] 2.5 Delete account sends `appleCode` for an Apple login; `askToSaveAfterPurchase()` and the check at app open; the daily pop-up (from the 2nd practice day, once a day, until logged in; `lockwords.loginAsk` in `SECURE_KEYS`).
- [x] 2.6 New texts + `npm run i18n:translate`, notes in `scripts/i18n/notes.json`; events in `src/analytics`. Jest, typecheck, lint, `npm run i18n:check`.
- [ ] 2.7 Not done: no simulator for this session (the lead owns it); the email code flow is covered by Jest only. Maestro flow `e2e/login.yaml` (tag `account`): email code on the local Supabase (Inbucket gives the code), records `e2e/videos/login-apple-google-email.mp4`.

## 3. Docs
- [x] 3.1 `docs/product.md` 8, `docs/events.md`, `docs/roadmap.md`, `docs/tech-debt.md` (Apple secret renew date; remove "Log in does nothing yet").

## 4. Rollout
- [ ] 4.1 The lead: add the server secrets to DigitalOcean and deploy; new native build (TestFlight + APK); web deploy.
- [ ] 4.2 Full tests after Hamid's first yes (Maestro `account` area on iOS and Android, `npm run e2e:web`, verifier agent).
- [ ] 4.3 Hamid's second yes; archive.
