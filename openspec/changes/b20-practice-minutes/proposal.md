# Proposal: Practice minutes

Epic: Build 20 feedback (V2, branch `v2`).

## Why
People do not know how long to keep practicing. Rounds of 10 feel endless: a round card comes, then another round, and there is no clear "done". Hamid wants a daily time promise in place of rounds: a few minutes a day, a calm clock that counts up, and a clear happy end.

## What Changes
- **Onboarding:** the "Words a day" page (O9) is replaced by a daily minimum ("at least"), asked on up to three pages that look the same: "Can you practice at least 4 minutes a day?" (big yes, small quiet "Not every day"), then the same for 3 minutes, then "Just 2 minutes a day?" with only a yes. Goals are 2, 3 or 4 minutes; 4 is the default and the main framing. (Hamid: the minutes question replaces words a day; 2026-12-12: minutes are a minimum, no 1 minute, the copy pushes toward yes.)
- **Practice screen (the Review tab):** no progress bar. Top left: a small circle that fills clockwise and a clock that counts up from 0:00 to the goal (for example 4:00). Never a countdown. The clock counts active time only (decided by Hamid): it stops while the app is in the background or after about 20 seconds with no touch.
- **No rounds for the learner.** Cards come one after another in the server's order (due words first, then new words while time is left, practice mixed in). The round card and the "rounds of 10" cut go away. **BREAKING** for the app's Review screen; old app versions keep working (see Impact).
- **When the goal is reached** the card on screen is finished first, then a few end cards in a row: (a) celebration and streak ("You made it!", "At least 4 minutes, done. Promise kept.", Kai in `celebrate`, the streak), (b) "You planted N words" with the list, (c) "You watered N words" with each word's plant. Then a page "Practice for 4 more minutes" with one big button and Kai in `cheer`, and a quiet "I'm done for today" link. Every picture and move here is the 2.2 garden and Kai of `b20-garden-animations`; nothing from PR #358.
- **Streak:** a day counts only when the day's goal was reached (decided by Hamid).
- **Things that hung on the round end move to after the goal:** Kai's message, the widget setup card, the rate prompt, the reminder ask, the Day 1 card, the reminder's "practiced today" rule.
- **Reminder:** five rotating texts, one per day by a pure rule: "Your 4 minutes are waiting", "Do you know these words?", "Can you remember these words?", "Just 4 minutes today?", "Do you remember “<word>”?", with the day's word or words. The server adds up to 2 extra words per reminder day.
- **Profile:** a "Practice time" row (at least 2, 3 or 4 minutes) replaces "Words a day". Existing learners get 4 minutes.
- **Server first, in its own PR:** daily minutes in the profile, the day's practice time, the streak by goal days, the goal in the summary. All new fields are optional, so old apps keep working.

Out of scope (other changes own them): renaming tabs and the floating Practice button (`b20-practice-tab-names`); the Kai and garden animations themselves (`b20-garden-animations`, the 2.2 handoff; this change only uses its `WordPlant`, `gardenEvent` and Kai states); PR #358's seed and watering moves (not used); language guessing (`b20-language-guess`); the level nudge and Kai's level message (`b20-level-fit`). Not here either: more than 4 minutes as a goal (the learner can always go on after it), a reminder hour setting.

Analytics events (`docs/events.md`): new `practice_minutes_set` (onboarding and Profile: `minutes`, `from`), `practice_goal_reached` (`minutes`, `planted`, `watered`, `streak_days`, `session`: 1 for the day's first goal, 2 and up for "4 more"), `practice_more_tapped`, `practice_stopped_today`. `round_finished` is no longer sent by the new app. `profile_saved` gets `daily_minutes`; the person property `words_per_day` is replaced by `daily_minutes`. `words_per_day_set` goes.

Figma (no frame exists yet for the new screens; Hamid or a design session adds them, see design.md):
- O9 words a day, V3: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-16574 (replaced)
- R1, S1 Review top bar and streak card, V3: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6008-5 · https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6059-2046
- RC1 to RC4b round card, V2: https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4052-1890 (removed)
- RA reminder ask: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6132-3224 · P1 Profile: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6017-4

Easy mode: nothing. Other languages: every new text is an i18n key and is translated with `npm run i18n:translate` (24 languages); the clock uses digits only.

## Capabilities

### New Capabilities
- `profile/mobile`: the Practice time row on Profile. (The folder is first made by the in-flight change `v2-decks-profile`; this delta only adds to it.)
- `notifications/mobile`: the rotating reminder texts, the rule for which a day gets, and the "goal reached today" rule. (The folder is first made by the in-flight change `b18-remember-word`.)
- `notifications/server`: up to 2 extra words per reminder day. (Same folder note.)

### Modified Capabilities
- `onboarding/mobile`: the minutes question replaces words a day; the plan box shows minutes.
- `onboarding/server`: the profile keeps daily minutes; words a day stays for old apps.
- `review/mobile`: the practice clock, cards with no rounds, the end cards, the "4 more minutes" page, and where the round-end parts go. The round end and the mid-round streak card are removed.
- `review/server`: the day's practice time, the streak by goal days, the goal in the summary, the new-word cap.

## Impact
- **Server PR (first, alone):** a migration (`profiles.daily_minutes`, `review_days.active_seconds`, `review_days.goal_met_at`), `apps/server/src/profile/`, `apps/server/src/onboarding/profile.ts`, `apps/server/src/db/profiles.ts`, `apps/server/src/review/summary.ts`, `apps/server/src/routes/review.ts` (summary, new practice-time route), `apps/server/src/review/store.ts` (history days), `apps/server/src/plan/routes.ts` (plan box), `apps/server/src/kai/onboarding.ts` (Kai's prompt), `apps/server/src/notifications/words.ts` and `routes/notifications.ts` (`more` words), `openapi.json`. Old apps: they send no practice time, so their days keep the old rule (a swipe counts the day); `wordsPerDay` and the round routes stay as they are.
- **App PR (after the server PR is live):** `src/app/(tabs)/review.tsx`, `src/app/review/round.tsx`, `src/review/` (round store, rounds, round card, round end, streak, day-one card, keeper), new `src/practice/` (clock, session, end cards, more page), `src/app/onboarding/words-a-day.tsx` → minutes pages, `src/onboarding/` (flow, store), `src/app/profile.tsx`, `src/components/chat/plan-box.tsx`, `src/notifications/`, `src/rate/`, `src/analytics/`, `src/i18n/en.json` and the locales, `src/api/schema.ts`. Maestro flows that swipe through round cards change.
- No new package. No native build needed.
- Docs the build must change (not in this PR, other spec PRs run in parallel): listed in design.md.
