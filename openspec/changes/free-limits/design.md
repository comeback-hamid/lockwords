# Design: Free limits

## Decided (Hamid, 2026-12-14)
- Trial and Pro: everything, no limit.
- Free: 4 practice minutes a day in total. After 2 minutes: only "2 more minutes". After 3 or 4: no next session. Only practice counts, not Kai chat or My plan.
- **The widget stays free for everyone for now** (his answer to the plan). F4 to F7 are parked. A widget limit can come later as a server setting.
- Encourage the learner to subscribe. Kai does not promote Pro in the chat.
- Limits go live together with the paywall; until then only learners flagged `free`. iOS only for now.
- Everything else (Kai chat, own decks, My plan) stays as today.

## 1. Who is Pro

### Plans
`free` · `trial` · `pro`. Trial and Pro act the same in this change. `trial` exists so analytics and the paywall can tell them apart.

### Where the answer comes from (first match wins)
1. **The test flag** on the server, per learner: `free`, `pro` or none. Set by a script (`npm run access:set -- <userId> free|pro|clear`, run on the cloud console). It lets Hamid test both versions on TestFlight before anything is sold.
2. **RevenueCat's entitlement `pro`**, once the paywall change wires it. RevenueCat's `appUserID` is our Supabase user id. The paywall change writes `proUntil` and `trial` into our table (by its webhook or a refresh call). Until then this source is always empty.
3. Otherwise `free`.

### The switch
Server settings, changed with a redeploy, never with an app update:
- `FREE_LIMITS` = `off` (default) · `test` · `on`.
  - `off`: nobody is limited. Today's behaviour.
  - `test`: only learners whose test flag is `free` are limited. For TestFlight.
  - `on`: every learner who is not trial or Pro is limited. Only when the paywall can really sell.
- `FREE_PRACTICE_MINUTES` = `4`.
- `FREE_LIMITS_PLATFORMS` = `ios`. The app sends its platform; Android and the web app get no limits until they can sell.

### `GET /v1/access`
```json
{
  "plan": "free",
  "limited": true,
  "limits": { "practiceMinutesPerDay": 4, "widget": true },
  "usedMinutesToday": 2,
  "trialAvailable": true
}
```
- For trial, Pro, `off`, or an unlisted platform: `limited: false`, `practiceMinutesPerDay: null`, `widget: true`.
- `trialAvailable`: true until RevenueCat says the learner had a trial. Only the button text uses it ("Try Pro free for 7 days" or "Get Lockwords Pro").
- Old apps never call it.

### Table
`learner_access`: `user_id` (key), `test_plan` (`free` · `pro` · null), `pro_until` (time or null), `trial` (yes/no), `source` (`revenuecat` · `test`), `updated_at`. Delete account removes the row.

### Right after a purchase
The paywall answers `purchased` or `restored`. The app then treats the learner as Pro at once (RevenueCat's own answer on the phone) and calls `POST /v1/access/refresh`.

## 2. The clock and the 4 minutes

### What counts
The free allowance counts **the minutes of the sessions the learner starts**, not the clock's seconds.
- The day's first session = the daily minimum (2, 3 or 4; Profile only offers these).
- Each "Practice for N more minutes" = N.
- Free learner, after the first session: `left = 4 − used`. The page offers the choices (2 · 3 · 4) that are ≤ `left`. With 2 left that is only 2, so the page shows one button "Practice for 2 more minutes" and no chips. With 0 or 1 left there is no session.

Why not the clock? The practice clock runs on every screen (Kai chat, My plan, the end cards; Hamid 2026-12-13), so after a 2-minute session the day's clock is often near 3 minutes. Counting the clock would block the "2 more minutes" Hamid asked for. Counting sessions matches his words exactly.

### The end of the 4 minutes in the middle of a card
It cannot cut a card. A session ends at its own goal, and the card on screen is finished first (today's rule, "Time is up mid-card"). The few extra seconds are never counted against the learner.

### The server keeps the count
- `POST /v1/review/practice-session { minutes, first }` when a session starts. The server adds `minutes` to the review day's `session_minutes` and answers `{ allowed, usedMinutes, leftMinutes }`.
- The first session of the day is always allowed.
- A free learner's "more" session that does not fit gets `allowed: false` (the app should never ask for it).
- The summary (`GET /v1/review/summary`) gets an optional `sessionMinutes`, so a reinstall the same day does not give 4 fresh minutes.

### Offline
- The app keeps the last `/v1/access` answer on the phone (`lockwords.access`, in `SECURE_KEYS`) and counts sessions itself in the practice state (`usedMinutes`).
- A session start that cannot reach the server is decided by the phone's count; the call is sent again later, like the practice time today.
- Never had an answer (first start offline): not limited. Onboarding needs the network anyway.
- The larger of the phone's and the server's count wins, as with the practice seconds.

### Trial ends during the day
Minutes used in the trial count too. Trial ended after 6 minutes: the next "more" shows F2. A session that is running when the trial ends is finished.

## 3. The widget
Free for everyone for now (Hamid, 2026-12-14). `/v1/access` still answers `limits.widget`, from the server setting `FREE_WIDGET_LIMIT` (default `off`, so always `true`). Nothing in the app reads it yet. A later change can use it with the parked Figma frames F4 to F7.

## 4. Encouraging to subscribe
- **Where the paywall opens:** F2 button (out of minutes) · F1 and F3 quiet links. Nowhere else.
- **Tone:** Kai celebrates first; the limit line is one plain sentence; no red, no countdown, no "Only today", no price on the limit pages (the paywall shows it).
- **F2 is the only page that comes by itself**, once per session end. Links are always there, never pushed.
- **Kai's chat never sells.** It keeps the trust rule in `docs/product.md` 4.

## 5. What the two changes need from each other
The paywall change (chat "🏗 Lockwords · Main (fork)") owns the paywall screens PW1 v2 and PW2, RevenueCat, purchases, restore, the trial reminder and the webhook.

**This change needs from the paywall change:**
1. One function: `openPaywall({ from }): Promise<'purchased' | 'restored' | 'closed'>` in `apps/mobile/src/paywall/open.ts`.
2. The entitlement name `pro` and `appUserID` = the Supabase user id.
3. The webhook (or refresh) writes `pro_until` and `trial` through `setStoreAccess()` from this change's `apps/server/src/access/store.ts`.
4. `paywall_shown` carries our `from`.
5. RevenueCat's trial eligibility for `trialAvailable`.

**The paywall change needs from this change:**
1. The `learner_access` table, `GET /v1/access`, `POST /v1/access/refresh`.
2. `useAccess()` and `refreshAccess()` in `apps/mobile/src/access/`.
3. The list of `from` values (proposal, "Analytics events").

**Until the paywall lands:** `openPaywall` is a small stand-in in this change: a sheet "Lockwords Pro is coming soon" with Close, answering `closed`. It is only reachable in `test` mode (on TestFlight for flagged learners). The paywall change replaces the stand-in file; no other file changes.

**Order:** whichever merges first creates `learner_access`; the other builds on it. `FREE_LIMITS=on` only after both are live and a real purchase worked on TestFlight.

## 6. Questions Hamid answered (2026-12-14)
1. Only practice counts for the 4 minutes, not Kai chat or My plan. (As recommended.)
2. Limits go live together with the paywall; he sets up the paywall and tests it. Until then `FREE_LIMITS=test`. (As recommended.)
3. iOS only for now; Android and the web later. (As recommended.)
4. Kai does not promote Pro in the chat. (As recommended.)
5. He sends a list of emails to mark as Pro, after login exists. The per-learner flag stays; the script takes a user id (an email option comes with login).
6. **Changed:** the widget stays free for everyone for now.

## Risks
- RevenueCat is not wired yet. Mitigation: the switch stays `off`; the stand-in paywall only in `test`.
- Two phones of one learner: the server count is shared; the larger count wins.
