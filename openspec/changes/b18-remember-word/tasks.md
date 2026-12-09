## 1. Server (PR `feature/b18-remember-word-server`, merged first)
- [x] 1.1 Tests first: `test/unit/notification-words.test.ts` (the days, the turns, a day keeps its word, bands, one kind, the language, the next decks) and `test/integration/notification-words.test.ts` (401, empty, the mix, another learner, the language).
- [x] 1.2 `src/notifications/words.ts` (pure rule), `src/db/notifications.ts` (reads), `src/routes/notifications.ts`, wired in `app.ts` and `index.ts`. `npm run openapi`.
- [x] 1.3 `docs/v2/contract.md` 5b, `apps/server/CLAUDE.md`, `docs/roadmap.md`.

## 2. Mobile (PR `feature/b18-remember-word`)
- [x] 2.1 `npx expo install expo-notifications`; its config plugin in `app.json` (no push entitlement, the Android small icon); the Jest stand-in in `jest.setup.tsx`.
- [x] 2.2 Tests first: `__tests__/notifications-rules.test.ts` (hour, one a day, past times, a finished round, when we ask), `notifications-device.test.ts` (permission, local scheduling, the Android channel, the tap, the browser), `notifications-sync.test.ts` (on, off, no permission, no connection, the round count, delete), `notifications-ask.test.tsx` (the card, the Profile row), `notifications-delete-account.test.ts`.
- [x] 2.3 `src/notifications/`: `rules.ts`, `device.ts` + `device.web.ts`, `sync.ts`, `reminder-ask.tsx`, `use-reminder.ts`. `api.fetchNotificationWords()`.
- [x] 2.4 Mounted: `startReminders()` in the root layout, `<ReminderAsk />` in the Review tab, the row in Profile, `forgetReminders()` in Delete account, the key in `SECURE_KEYS`.
- [x] 2.5 8 texts in `en.json`, all 24 languages (`npm run i18n:translate`; Malay and Hebrew by hand, see the PR).
- [x] 2.6 Jest, typecheck, lint; the web build (`npx expo export -p web`).
- [ ] 2.7 Not done: analytics events, the library is not merged yet. Four places are marked `// analytics: …` in `src/notifications/sync.ts`.
- [ ] 2.8 Not done: a Maestro flow, helpers run no simulator tonight (the lead checks on the simulator). A system permission pop-up and a notification on the lock screen need a hand check on a phone anyway.

## 3. Docs
- [x] 3.1 `docs/product.md` 7.2 (Settings) and 7.4 (the rule), section 7.0 list and open decisions; `docs/roadmap.md`; `apps/mobile/CLAUDE.md`.
- [ ] 3.2 Not done: Figma (the ask card, the Profile row). Helpers do not touch Figma; the lead adds them.

## 4. Rollout
- [ ] 4.1 A new native build (build 18) on Hamid's iPhone; he turns the reminder on and gets a word at 19:00; a tap opens Review on it.
- [ ] 4.2 After his yes: the full tests; archive.
