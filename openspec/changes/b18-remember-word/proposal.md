## Why
Hamid (2026-12-09, feedback item 121): "Notifications: a daily 'Do you remember this word?' with a word from the next deck the learner likely doesn't know, or a word recently swiped Hard. High level = in English; low level = in their own language. Decide timing and limits (one a day, at a good hour, ask permission at a good moment, not on first open)."

A learner who does not open the app forgets it. One word a day on the lock screen brings them back, and a tap opens Review on that word.

Epic: 6 Widgets and the lock screen (`docs/roadmap.md`). Built overnight for build 18; Hamid said to decide timing and limits ourselves.

## What Changes
- **One notification a day, at 19:00 on the phone's clock.** Title "Do you remember this word?", body the word. Never between 22:00 and 08:00. Never more than one a day.
- **Local only.** The phone schedules the notifications itself (`expo-notifications`), for the next 7 days, and makes them again every time the app starts, comes to the front, or a round ends. No push token, no server push: Expo push and Firebase are blocked for many learners.
- **The server picks the words** (`GET /v1/notifications/words`): words swiped Hard and unseen words of the deck in use and the next deck take turns, a day each.
- **A learner who finished a round today gets none today.**
- **The language** of the title is the app's language: the learner's own for Brand new and Beginner, the learned language for everyone else (`docs/product.md` 7.6).
- **Permission at a good moment.** Never on first open. After the 2nd finished round, or after a round finished on a later day than the first one, Kai asks on the round card: "Can I send you one word a day, so you don't forget it?" with "Yes, remind me" and "Not now". Only a yes shows the system's question. We ask once.
- **Profile → "Daily word reminder"**: a switch to turn it on or off later.
- **A tap opens Review on that word**, the same way as a tap on the widget.
- **Delete account** cancels every waiting notification and forgets what the phone kept.

Out of scope: push from the server, a choice of the hour, more than one notification a day, the web (it has no notifications).

Analytics events: none yet (the library is being added by another change). Four places are marked in the code: `notification_permission_asked`, `notification_permission_answered`, `notification_scheduled`, `notification_opened`.

Figma: a new small card over the round card (Kai, one line, two buttons) and a new row on Profile. Not in Figma yet: the lead adds them.

Easy mode: the title is in the learner's own language for Brand new and Beginner. Other languages: 8 new texts, in all 24 languages.

## Capabilities
### New Capabilities
- `notifications/mobile`: the daily word reminder on the phone (hour, limits, the ask, the Profile switch, the tap).
- `notifications/server`: `GET /v1/notifications/words`.
### Modified Capabilities
None.

## Impact
- Server (PR 1, merged first): one route, no table. Old builds never call it.
- App: new package `expo-notifications` (with its config plugin in `app.json`: no push entitlement, the Android small icon). **Needs a new native build.** New folder `src/notifications/`; one line each in `src/app/_layout.tsx`, `(tabs)/review.tsx`, `src/app/profile.tsx`, `src/profile/delete-account.ts`, `src/api/client.ts`, `src/auth/session-storage.ts`.
- `docs/product.md` 7.2 and 7.4, `docs/v2/contract.md` 5b, `docs/roadmap.md`.
