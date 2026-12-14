# Proposal: Free limits (4 practice minutes a day, no widget)

Epic: 7, Paywall + trial (`docs/roadmap.md`, the `free-limits` item). Branch `v2`.

## Why
Lockwords gets a soft paywall: "7 days free, then $49.99 a year" (Hamid, 2026-12-14; the paywall itself is another change). A soft paywall needs a free version that is useful but clearly smaller than Pro. Hamid decided what the free version is (2026-12-14, his words in short):

> "A user on the trial can use everything. For the free version: they can do daily practice, but up to just 1 round. There is no widget: the widget is limited for free users. A free user can only practice 4 minutes a day. If they practiced 2 minutes and want another round, it can be only 2 minutes. If they practiced 3 or 4 minutes, they cannot start the next round, because they don't have enough minutes left. And you have to encourage them to subscribe."

## What Changes
- **Three plans.** `free`, `trial`, `pro`. Trial and Pro get everything with no limit. Only `free` has limits.
- **Free = 4 practice minutes a day.** Counted by the sessions the learner starts: the day's first session (their daily minimum: 2, 3 or 4) plus every "Practice for N more minutes" session. The practice more page offers only what still fits:
  - after 2 minutes: only "Practice for 2 more minutes" (no 2 · 3 · 4 chips) and a quiet link "Want more time? Try Pro free for 7 days" (Figma F1);
  - after 3 or 4 minutes: no more session. A friendly page: Kai still celebrates, "You've used today's 4 free minutes. With Pro you can practice as long as you like.", the green button "Try Pro free for 7 days" (opens the paywall) and "See you tomorrow" (Figma F2, then F3).
  - The Practice button on My plan and on a deck page, and "Practice more" on the done page, follow the same rule.
- **Free = no lock screen or home screen widget.**
  - The widget card after the end cards becomes a locked card: "Your hard words, on your lock screen", "The widget is part of Lockwords Pro. Try it free for 7 days.", "Try Pro free for 7 days" (Figma F4). Same "comes back" rule as today.
  - The widget guide page (from Profile and the card) keeps its videos, and both buttons say "Unlock with Pro · 7 days free" (Figma F5).
  - A widget that is already on the phone (added in the trial, or from the phone's widget list) shows no words: "Your words wait · Unlock with Pro". A tap opens the app on the paywall (Figma F6, F7).
- **Everything else stays as today, free and unlimited** (Hamid named only these two limits): reviews and swipes inside the 4 minutes, Kai chat, own decks, adding words, My plan, plan changes, Profile, reminders. More limits (for Kai or own decks) are only a later option, not part of this change.
- **The server decides.** A new `GET /v1/access` says the plan and the limits. Numbers live on the server (`FREE_PRACTICE_MINUTES=4`), so we can change them with no app update. A switch `FREE_LIMITS` = `off` (default) · `test` · `on`.
- **Who is Pro.** RevenueCat's entitlement `pro`, once the paywall change wires it. Until then a per-learner flag on the server (`free` or `pro`), set by a script, so we can test free and Pro on TestFlight. In `test` mode only learners flagged `free` see limits.
- **Encouraging to subscribe, kindly.** The paywall opens only from a moment of need or a tap: out of minutes (F2), the quiet links (F1, F3), the locked widget card (F4), the widget guide (F5), a tap on a locked widget (F6, F7). At most one automatic ask a day (the locked widget card never shows on a day the learner already saw F2). Kai never sells in the chat.
- **One paywall.** Every "Try Pro" button calls the paywall change's `openPaywall({ from })`. This change builds no paywall screen.
- **Old app builds keep working.** Every new server field is optional. Old builds never call `/v1/access` and never send a session, so they see no limits. The widget plan is locked only for an app that asks for it (`?locked=ok`).

## Out of scope
- The paywall screens, RevenueCat SDK, purchases, restore, the trial reminder, receipts and the RevenueCat webhook: the paywall change (Hamid's chat "🏗 Lockwords · Main (fork)"). See design.md, "What the two changes need from each other".
- Android and the web app: no limits there until they can sell (server setting `FREE_LIMITS_PLATFORMS=ios`).
- The Android widget's locked look (native, Android is after V2).
- A new native locked look for the iOS widget with a drawn lock. First version: the locked text in today's layout, which an over-the-air update can ship. The drawn lock (F6, F7) comes with the next native build.
- Limits on Kai chat, own decks or plan changes (a later option only).
- Profile "Lockwords Pro" row (manage, restore): the paywall change.

## Analytics events (`docs/events.md`, added in the build)
- `free_limit_reached`: the learner has no free minutes left and a page says so. `minutes_used` (number), `from` (`more_page` · `practice_button` · `done_page` · `app_open`).
- `upgrade_tapped`: a "Try Pro" button or link was tapped. `from` (`minutes_used` · `minutes_link` · `done_link` · `widget_card` · `widget_guide` · `locked_widget`). The paywall change sends `paywall_shown` with the same `from`.
- `widget_locked_seen`: a free learner saw a locked widget place. `where` (`card` · `guide` · `widget_tap`).
- `practice_more_shown` gets `left` (number of free minutes left, or none for trial and Pro).
- Person property `plan` (`free` · `trial` · `pro`).

## Figma
New page "7 · Free version (2026-12-14)" in the V3 file, frames F1 to F7 (waits for Hamid's yes):
- F1 practice more, 2 minutes left: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16214
- F2 the 4 free minutes are used: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16229
- F3 see you tomorrow, free: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16244
- F4 locked widget card: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16297
- F5 widget guide, free: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16713
- F6 lock screen widget, free: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16757
- F7 home screen widgets, free: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16769
- Based on E3 (6150:4026), E4 (6150:4142), W1 card (6011:1617), W2a (6017:253), W1 lock (6017:346), W3 home (6017:395).
- The paywall it opens: PW1 v2 (6165:4405), then PW2 (6163:4438), page "1 · Onboarding".

Pictures: `~/research/lockscreen-words/free-limits-2026-12-14/`.

## Easy mode and other languages
Easy mode: nothing. Other languages: every new text is an i18n key, translated with `npm run i18n:translate`, with notes in `scripts/i18n/notes.json`. Numbers are digits.

## Impact
- Server: new `src/access/` (plan, limits, the per-learner flag), `GET /v1/access`, `POST /v1/review/practice-session`, a column for the day's session minutes, the widget plan's `locked`. Its own PR first.
- App: `src/access/` (read, keep, refresh), the practice more page, the done page, the Practice buttons, the widget card, the widget guide, the widget sync and tap. Over-the-air update is enough; no native build for the first version.
- Docs: `docs/product.md` 9 (done in this plan PR), `docs/events.md`, `docs/architecture.md`, `docs/roadmap.md`.
