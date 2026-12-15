## Why
Google Play asks every app with a chat that writes its own answers to have a report button inside the app ("in-app user reporting or flagging features", "without needing to exit the app": https://support.google.com/googleplay/android-developer/answer/13985936). Lockwords has none. Hamid (2026-12-15) said yes to a small Report button, **on Android only**.

Epic: store release (`docs/roadmap.md`).

## What Changes
Second look (Hamid, 2026-12-15: a flag beside every message is too much; "yes, build" one flag on top, "make it possible if I want to remove this flag from server side after approval").
- **Android:** one small flag in the top bar of every Kai chat (the onboarding chat, the Kai tab, Make a sentence), next to the translation switch. It reports Kai's last 5 messages.
- **Android:** press and hold a message of Kai reports that one message. This is always there.
- Both open the same short sheet: four reasons, Send, a thank-you line. The learner never leaves the app.
- **A server switch** (`REPORT_FLAG`, on by default) hides the flag with no new app. It never removes reporting: Google's rule also holds after the review, so press and hold stays.
- **Server:** `POST /v1/kai/report` saves the report (who, which chat, the text, the reason, the time). `npx tsx scripts/reports.ts` prints them for us. Delete account removes them.
- **iPhone and web:** nothing new on the screen.

Out of scope (asked to Hamid, not built): the same button on word cards, quick checks and the plan.

Analytics events: none. The reports are counted on the server; the message's text never goes to analytics.

Easy mode: the same. Other languages: every new text is translated.

## Capabilities
### Modified Capabilities
- `kai/mobile`: the flag, press and hold, and the sheet, Android only.
- `kai/server`: the report route and how we read reports.
- `account/server`: Delete account removes reports.

## Impact
- Server: one new table `message_reports` (add-only migration), two new routes. Old apps never call it.
- App: `components/chat/report-message.tsx` (new), `KaiHeader`, `ChatBubble`, one line in each of the three chats, `api/client.ts`, one new icon. JavaScript only: no new package, no native change.
- The server part must be live before an app with the button is used.
