# Design: Practice minutes

## Context
See proposal.md for the why. What the code does today:
- **App:** `src/app/(tabs)/review.tsx` cuts the server's items into rounds of 10 to 15 (`src/review/rounds.ts`, `cutRound`, `ROUND_MIN`) and ends each one with the round card (`src/review/round-card.tsx`, made by `src/review/round-end.ts`). A swipe on the round card goes on: Kai's message (`goOn` → Kai tab), then the widget setup card (`widgetCardDue`), then the next round (`goNext`, `POST /v1/review/next`, asked early in `askEarly`). The first round card of a day is the streak card (`src/review/streak.ts`, `streakCard`); the very first one is the Day 1 card (`src/review/day-one-card.tsx`). The rate prompt watches the round card (`src/rate/ask.ts`, `watchRounds`, `roundDone`). The reminder ask sits on the round card (`src/notifications/reminder-ask.tsx`) and "a round finished today" stops today's reminder (`src/notifications/rules.ts`, `roundEnded`, `doneDay`). The open round is kept on the phone (`src/review/round-keeper.ts`).
- **Onboarding:** `src/app/onboarding/words-a-day.tsx` (5, 10, 15, 20) saves the profile; `src/onboarding/flow.ts` gives it step 9.
- **Server:** `profiles.words_per_day` drives today's first new words (`review/store.ts` `day()`, `room`) and the daily cap (`review/round.ts` `dailyCap`). `streakDays` (`review/summary.ts`) counts days with at least one swipe; it feeds the summary and Kai's streak opener (`kai/tab.ts`). `review_days` holds one row per learner per review day.

## Goals / Non-Goals
**Goals:** a daily goal in minutes that the server knows; a clock the learner trusts; one clear end per session; old app builds keep working while the new app ships.

**Non-Goals:** changing the SRS, the item order or the practice rules; new art or Kai moves (`b20-garden-animations`, and the "Missing from 2.2" list for Hamid); a reminder hour; a goal above 4 minutes.

## Decisions

### 1. The phone measures the time, the server keeps it
Only the phone knows when the learner touches the screen. So the phone counts active seconds and sends today's total (`POST /v1/review/practice-time`). The server keeps the larger value per review day in `review_days.active_seconds` and sets `review_days.goal_met_at` the first time it reaches `daily_minutes × 60`. The server cuts a rise that is faster than real time (plus 60 seconds) so a broken clock cannot fake a streak.
- Why not count on the server from swipe times (as `todayNumbers` does for `minutes`)? A swipe log cannot see a learner reading the back of a card, and it would need a guess for the last card. The phone already knows "in front" and "touched".
- Why a total, not "add 30 seconds"? A retry or a double send cannot count twice.

### 2. Old days and old apps keep the old streak rule
A review day with `active_seconds` null (no practice time ever sent that day) counts when it has a swipe, as before. A day with practice time counts only when `goal_met_at` is set. So old apps keep their streak, and a learner who updates keeps the days before the update.

### 3. `daily_minutes` is a new nullable column; null reads as 4
No backfill. Existing learners read 4 (Hamid: existing users get 4 minutes). `words_per_day` stays and keeps driving the new-word numbers for every app, so the server's item order and caps do not change in this change. New learners save no words a day and get 10, the default.

### 4. Rounds stay on the server as answers; the learner sees one stream
`GET /v1/review` and `POST /v1/review/next` stay as they are. The app plays one answer after another. The "Got it comes back in the next round" and "Hard once in the next round" rules still work, because each answer is still a round on the server. `cutRound`, `ROUND_MIN`, `opensAlone` and the round card go. `askEarly` stays: the next answer is asked when 3 items are left, so no card waits.

### 5. A session is the unit of the end cards
A session starts at 0:00 and ends at the goal: the day's first one, then one per "Practice for N more minutes". The session keeps its own log (the round store's `log`, with each word's text and its stage before and after), and the end cards count that log, not the day. The session, its log, its clock and where it stands (playing, end card 1 to 3, Kai, widget, more page, done) are kept on the phone with the open items (`round-keeper.ts`), so a restart opens the same place. Today's seconds for the day goal are the sum of the sessions; the clock of a "4 more" session shows its own seconds.

### 6. The clock
A pure module (`src/practice/clock.ts`) takes events (touch, app in front or not, screen on or not, now) and gives seconds. Each gap between two events counts up to 20 seconds. The screen ticks once a second from it. The top row shows the circle (an SVG arc; `react-native-svg` is already in the app) and `m:ss`. Dev builds may set `EXPO_PUBLIC_PRACTICE_MINUTE_SECONDS` (for example 10) so a Maestro flow reaches the goal fast; release builds ignore it.

### 7. The end cards and pages: only the 2.2 garden and Kai
Hamid (2026-12-12): use only the 2.2 garden and Kai animations everywhere. So every picture and move on the end cards, the practice more page and the done page comes from `b20-garden-animations` (the "Kai & the word garden · Lockwords 2.2" handoff): `WordPlant` with an event (`plant`, `water`, `grow`, `back`), `gardenEvent(before, after, id)` to pick the event, and the Kai states `celebrate`, `cheer`, `goodnight`. PR #358's seed, drop and watering-can moves are not used, here or on the done page.
- The end cards use the round card's frame (the size of a word card, washi tape, swipe or tap to go on, "Swipe to continue" under it, no Undo). Card a replaces the round card and the streak card (Kai `celebrate`); on the very first goal it is the Day 1 card with the promise line added; a "4 more" session's card a has Kai `cheer`.
- Cards b and c: a big `WordPlant` (96 pt) on top playing `plant` or `water`, then a scrolling list of words, each with a 32 pt `WordPlant` that plays its event once when its row first shows (the size `b20-garden-animations` proposes). The session log keeps each word's state before the first save and after the last, which is what `gardenEvent` needs.
- The practice more page: Kai plays `cheer` once, then idle. The done page: Kai `goodnight`, and over each number a 96 pt `WordPlant` (seed playing `plant`, sprout playing `water`) in place of today's `DayCounts` seed and drop.
- Order of work: app PR 2B starts after the `WordPlant` PR of `b20-garden-animations` (its PR B) is merged. If it is not, 2B waits; it does not draw its own plants.

#### Missing from 2.2 (Hamid makes them; until then the stand-in in brackets)
1. **An eager "let's go" Kai loop** for the practice more page (2.2 has `celebrate` and `cheer` as one-shots, then Kai rests) [`cheer` once, then idle].
2. **A big "planted" picture** for card b and the done page, for example a row of fresh pots with seeds going in [one 96 pt `WordPlant` playing `plant`].
3. **A big "watered" picture** for card c and the done page; 2.2 has no watering can or drop of its own, only the water inside each clip [one 96 pt `WordPlant` (sprout) playing `water`].
4. **The picture for the three minutes pages in onboarding** (the same picture on each page), for example Kai with a small clock [Kai `hello`].
5. **A streak picture in the 2.2 style** for card a and the Day 1 card; the flame is the app's own V3 drawing, not part of 2.2 [the current flame].

### 8. Where each round-end part goes
| Before (round end) | After |
|---|---|
| Round card (every round) | Gone. End cards after the goal. |
| Streak card on the day's first round card | Celebration card (card a), streak counts up on the day's first goal. |
| Day 1 card after the first round | Card a of the first goal ever. |
| Kai's message after the round card (Kai tab) | After the end cards, before the more page. |
| Widget setup card (once a day) | After Kai's message, before the more page. |
| Rate prompt 3 s after a good round card; "rounds on 3 review days" | 3 s after card a of a good session; "goal reached on 3 review days" (`roundDone` → `goalDone`). |
| Reminder ask on a round card, after the 2nd round | Over the practice more page, after the 2nd goal. |
| Reminder: "a round finished today" stops today's | "Goal reached today" stops today's; made again on the goal. |
| `round_finished` event | `practice_goal_reached`. |
| "Done for today ✅" round card, "All done for today" screen | The done page ("See you tomorrow") after "I'm done for today". |
| "Kai is making your next words" round card | The same line on the empty stack, clock stopped. |

### 9. Onboarding pages and the reminder rule
- The three minutes pages are one screen with a `minutes` value (4, 3, 2): the picture, title, line and buttons come from i18n keys per value. Page 3 has no quiet link. The step number stays 9.
- `reminderTemplate(day, wordCount)` in `src/notifications/rules.ts`: days since 2026-01-01 modulo 5 picks `waiting`, `know`, `remember`, `just`, `one`; with one word `know` → `just` and `remember` → `one`, so two days in a row never match. Pure and tested.

### Hamid decided (2026-12-12)
- The minutes are a minimum ("at least"); every text stresses "at least" or "just".
- Onboarding: 4 minutes first, copy that pushes toward yes; no → 3 minutes; no → 2 minutes with only a yes. No 1-minute goal. Goals: 2, 3, 4; default 4.
- The reminder texts rotate (five templates) and carry the word or words.
- Only the 2.2 garden and Kai animations, everywhere; nothing from PR #358. What 2.2 lacks is listed above for Hamid.

### Decided (small things Hamid left to us)
- **Time up mid-card:** the card or quick check on screen is finished first; the end cards come after its swipe or answer. Items not shown wait for the next session that day.
- **Stop for today:** a quiet text link "I'm done for today" under the big button; it opens a calm "See you tomorrow" page with the day's numbers and a quiet "Practice more" link. Leaving the tab also works.
- **Profile choices:** 2, 3 and 4 minutes, the same as onboarding. No longer goals: Hamid did not ask for them, and after the goal the learner can always go on.
- **"4 more minutes":** a new session from 0:00; its end cards say "You did 4 more minutes!", no count-up of the streak, normal confetti.
- **Streak flame** stays at the right of the top row.
- **Reminder texts:** five templates that take turns by day (spec `notifications/mobile`); the server adds up to 2 `more` words per day for the plural ones.
- **The new-word numbers do not follow the minutes:** 10 new words in the day's first answer, 5 per next answer, a cap of 20 a day (as today). Time decides how many the learner sees.
- **Kai tab and Make a sentence do not count** as practice time; Spell it and Make a sentence cards inside practice do.
- **A gap without touch counts up to 20 seconds.** At 04:00 the clock starts again for the new day.

## Risks / Trade-offs
- [A learner leaves a card on screen without touching it] → counted up to 20 seconds per gap only.
- [The old streak rule for days with no sent time lets a learner on an old build keep a streak without the goal] → accepted; it ends when they update.
- [Many Maestro flows swipe through round cards (`e2e/subflows/play-round.yaml`, `next-round.yaml`, `first-round.yaml`, `leave-day-one.yaml` and about 20 flows)] → the app PR updates the subflows first, uses the dev minute setting, and runs the review and onboarding areas after Hamid's first yes.
- [Tests that check rounds of 10 and the round card become untrue] → replaced by tests of the new rule in the same PR, listed under `Tests replaced:` (V2 rule).
- [Two parallel b20 changes touch the Review tab] → this change owns `src/app/(tabs)/review.tsx`, `src/review/round*.ts*`, `src/practice/`; `b20-practice-tab-names` owns `(tabs)/_layout.tsx`; `b20-garden-animations` owns `WordPlant` and Kai moves. If two touch one file, the second merges `origin/v2` and keeps both.
- [No Figma frame for the new screens] → the app follows this spec and the V3 round card look; a design session adds frames to the V3 file in the same work (AGENTS.md: a look change updates Figma).

## Migration Plan
1. **Server PR** (alone, first): migration (`profiles.daily_minutes` int null; `review_days.active_seconds` int null; `review_days.goal_met_at` timestamptz null), routes, `openapi.json`. Old apps see only new optional fields. Merge, deploy, check one request and answer on the live server.
2. **App PR**: built against the live server. Rollback: the server part is harmless without the app; the old app ignores it.

## Docs the build must change (not in this spec PR)
`docs/product.md`:
- 7.1 Onboarding: step 6 "Words a day" → the three minimum pages (4, 3, 2); step 9 plan box ("words a day" → minutes); step 11 "First round" → the first session; the O14 "After the first round" streak card lines.
- 7.0 V3: "End of a round" block, "Top row: the progress bar…", the round page and streak card lines.
- 7.2 Review: "Round 4" (rounds of 10 to 15, the round card, confetti on every round card, only the progress bar, after the round card, New words per day), "Rate the app" (the moment and "3 review days"), "Streak", the "All cards done" / "All done for today" lines, Profile "You" and Settings ("Words a day" → "Practice time").
- 7.4a The daily word reminder: the five rotating texts and the extra words, "Not after practice", "We ask at a good moment".
- Line 267 (the day-end pictures): the done page's 2.2 plants.
- 7.5 SRS: "Extra rounds go past the day's cap… (2 × the words a day)" wording; "Planted and watered" stays.
`docs/screens.md` (new frames), `docs/events.md` (the events in proposal.md), `docs/v2/contract.md` (practice-time route, summary and profile fields), `docs/roadmap.md`, `apps/mobile/CLAUDE.md` if it names rounds.
