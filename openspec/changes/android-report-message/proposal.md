## Why
Google Play asks every app with a chat that writes its own answers to have a report button inside the app ("in-app user reporting or flagging features", "without needing to exit the app": https://support.google.com/googleplay/android-developer/answer/13985936). Lockwords has none. Hamid (2026-12-15) said yes to a small Report button, **on Android only**.

Epic: store release (`docs/roadmap.md`).

## What Changes
- **Android:** every message of Kai has a small report icon next to it, in all three chats: the onboarding chat, the Kai tab, and Make a sentence (with its questions about the word).
- A tap opens a short sheet: "What is wrong with this message?", four reasons, Send. Then a thank-you line. The learner never leaves the app.
- **Server:** `POST /v1/kai/report` saves the report (who, which chat, the message's text, the reason, the time). `npx tsx scripts/reports.ts` prints them for us. Delete account removes them.
- **iPhone and web:** nothing new on the screen.

Out of scope (asked to Hamid, not built): the same button on word cards, quick checks and the plan.

Analytics events: none. The reports are counted on the server; the message's text never goes to analytics.

Easy mode: the same. Other languages: every new text is translated.

## Capabilities
### Modified Capabilities
- `kai/mobile`: the report button and its sheet, Android only.
- `kai/server`: the report route and how we read reports.
- `account/server`: Delete account removes reports.

## Impact
- Server: one new table `message_reports` (add-only migration), one new route. Old apps never call it.
- App: `components/chat/report-message.tsx` (new), `ChatBubble`, one line in each of the three chats, `api/client.ts`, one new icon. JavaScript only: no new package, no native change.
- The server part must be live before an app with the button is used.
