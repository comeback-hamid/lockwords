# Proposal: Free limits (4 practice minutes a day)

Epic: 7, Paywall + trial (`docs/roadmap.md`, the `free-limits` item). Branch `v2`.

**Approved by Hamid, 2026-12-14, with one change:** "We can keep the widget free for everyone for now." So free = only the 4 practice minutes a day. The widget limit (Figma F4 to F7) is parked. His other answers: only practice counts for the 4 minutes, not Kai chat or My plan; limits go live together with the paywall (until then only learners flagged `free`); iOS only for now; Kai does not promote Pro in the chat; he sends a list of emails to mark as Pro later (after login exists).

## Why
Lockwords gets a soft paywall: "7 days free, then $49.99 a year" (Hamid, 2026-12-14; the paywall itself is another change). A soft paywall needs a free version that is useful but clearly smaller than Pro. Hamid decided what the free version is (2026-12-14, his words in short):

> "A user on the trial can use everything. For the free version: they can do daily practice, but up to just 1 round. There is no widget: the widget is limited for free users. A free user can only practice 4 minutes a day. If they practiced 2 minutes and want another round, it can be only 2 minutes. If they practiced 3 or 4 minutes, they cannot start the next round, because they don't have enough minutes left. And you have to encourage them to subscribe."

## What Changes
- **Three plans.** `free`, `trial`, `pro`. Trial and Pro get everything with no limit. Only `free` has limits.
- **Free = 4 practice minutes a day.** Counted by the sessions the learner starts: the day's first session (their daily minimum: 2, 3 or 4) plus every "Practice for N more minutes" session. The practice more page offers only what still fits:
  - after 2 minutes: only "Practice for 2 more minutes" (no 2 · 3 · 4 chips) and a quiet link "Want more time? Try Pro free for 7 days" (Figma F1);
  - after 3 or 4 minutes: no more session. A friendly page: Kai still celebrates, "You've used today's 4 free minutes. With Pro you can practice as long as you like.", the green button "Try Pro free for 7 days" (opens the paywall) and "See you tomorrow" (Figma F2, then F3).
  - The Practice button on My plan and on a deck page, and "Practice more" on the done page, follow the same rule.
- **Everything else stays as today, free and unlimited:** the lock screen and home screen widget (Hamid, 2026-12-14: free for now), Kai chat, own decks, adding words, My plan, plan changes, Profile, reminders. More limits (for Kai or own decks) are only a later option, not part of this change.
- **The server decides.** A new `GET /v1/access` says the plan and the limits. Numbers live on the server (`FREE_PRACTICE_MINUTES=4`), so we can change them with no app update. A switch `FREE_LIMITS` = `off` (default) · `test` · `on`. A widget limit can come later as a server setting (`FREE_WIDGET_LIMIT`, default `off`; nothing reads it yet).
- **Who is Pro.** RevenueCat's entitlement `pro`, once the paywall change wires it. Until then a per-learner flag on the server (`free` or `pro`), set by a script, so we can test free and Pro on TestFlight. In `test` mode only learners flagged `free` see limits.
- **Encouraging to subscribe, kindly.** The paywall opens only from a moment of need or a tap: out of minutes (F2) and the quiet links (F1, F3). Kai never sells in the chat.
- **One paywall.** Every "Try Pro" button calls the paywall change's `openPaywall({ from })`. This change builds no paywall screen.
- **Old app builds keep working.** Every new server field is optional. Old builds never call `/v1/access` and never send a session, so they see no limits.

## Out of scope
- The paywall screens, RevenueCat SDK, purchases, restore, the trial reminder, receipts and the RevenueCat webhook: the paywall change (Hamid's chat "🏗 Lockwords · Main (fork)"). See design.md, "What the two changes need from each other".
- Android and the web app: no limits there until they can sell (server setting `FREE_LIMITS_PLATFORMS=ios`).
- Any widget limit (parked by Hamid, 2026-12-14; Figma F4 to F7 marked parked).
- Limits on Kai chat, own decks or plan changes (a later option only).
- Profile "Lockwords Pro" row (manage, restore): the paywall change.

## Analytics events (`docs/events.md`, added in the build)
- `free_limit_reached`: the learner has no free minutes left and a page says so. `minutes_used` (number), `from` (`more_page` · `practice_button` · `done_page` · `app_open`).
- `upgrade_tapped`: a "Try Pro" button or link was tapped. `from` (`minutes_used` · `minutes_link` · `done_link`). The paywall change sends `paywall_shown` with the same `from`.
- `practice_more_shown` gets `left` (number of free minutes left, or none for trial and Pro).
- Person property `plan` (`free` · `trial` · `pro`).

## Figma
New page "7 · Free version (2026-12-14)" in the V3 file. F1 to F3 approved; F4 to F7 parked:
- F1 practice more, 2 minutes left: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16214
- F2 the 4 free minutes are used: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16229
- F3 see you tomorrow, free: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16244
- F4 locked widget card: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16297 (PARKED)
- F5 widget guide, free: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16713 (PARKED)
- F6 lock screen widget, free: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16757 (PARKED)
- F7 home screen widgets, free: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16769 (PARKED)
- Based on E3 (6150:4026) and E4 (6150:4142).
- The paywall it opens: PW1 v2 (6165:4405), then PW2 (6163:4438), page "1 · Onboarding".

Pictures: `~/research/lockscreen-words/free-limits-2026-12-14/`.

## Easy mode and other languages
Easy mode: nothing. Other languages: every new text is an i18n key, translated with `npm run i18n:translate`, with notes in `scripts/i18n/notes.json`. Numbers are digits.

## Impact
- Server: new `src/access/` (plan, limits, the per-learner flag), `GET /v1/access`, `POST /v1/review/practice-session`, a column for the day's session minutes. Its own PR first.
- App: `src/access/` (read, keep, refresh), the practice more page, the done page, the Practice buttons. Over-the-air update is enough; no native build.
- Docs: `docs/product.md` 9 (done in this plan PR), `docs/events.md`, `docs/architecture.md`, `docs/roadmap.md`.
