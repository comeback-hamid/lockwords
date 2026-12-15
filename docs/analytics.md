# Analytics: what we measure and the 3 funnels

PostHog, EU cloud. Every event, its properties and where it is sent from: **`docs/events.md`** (the full list; the
types are in `apps/mobile/src/analytics/events.ts`). This page says what each feature sends and which funnels to make.
Last updated 2026-12-15.

## The dashboards (as code)
`scripts/posthog-charts.mjs` is the list, `scripts/posthog.mjs` makes them:
- `npm run posthog -- check`: asks PostHog every chart's question and says which have data. Reads only.
- `npm run posthog -- apply`: makes or updates the five dashboards and the group "Internal / Test users". It can run again; nothing is made twice. The key `POSTHOG_PERSONAL_API_KEY` needs **write** on **Dashboard**, **Insight** and **Cohort** (PostHog: Settings → Personal API keys). On 2026-12-15 it could only read, so this has not run yet.

| Dashboard | What it shows |
|---|---|
| Lockwords · Retention | practiced again after 1, 3, 7 days: everyone, and by level, learned language, own language, reason, platform, number of language apps, would pay |
| Lockwords · Onboarding | where people stop, the word test, the tutorial, what they answered |
| Lockwords · Kai chat | messages per person and day, share who used voice, typed or tapped, why the mic failed |
| Lockwords · Errors | server errors by route and status, no connection, app errors |
| Lockwords · Paying | empty until the paywall is live: who pays, by "would you pay?" |

All of them leave out our team's phones and Apple's test phones (`docs/events.md`, "Our own team").

## Every feature and its events

| Feature | Events |
|---|---|
| App start, front, back, errors | `app_opened`, `app_foregrounded`, `app_backgrounded`, `screen`, `app_error`, `server_error`, `network_error` |
| Onboarding questions | `onboarding_intro_card`, `onboarding_step_done` (`learning`, `speaks`, `level`, `app_language`, `word_test`, `goal`, `exam`, `language_apps`, `would_pay`, `promise`), `onboarding_app_language_pick`, `word_test_started`, `word_test_finished`, `profile_saved` |
| The 2-minute promise page | `promise_shown`, `onboarding_step_done` with `step` = `promise` (the name is never sent) |
| Onboarding chat and plan | `onboarding_kai_turn`, `onboarding_kai_answered` (tap, typed, voice), `plan_started`, `plan_made`, `plan_failed`, `onboarding_finished` |
| First round and its tutorial | `first_round_started`, `tutorial_step_shown`, `tutorial_step_done` (with `seconds`), `first_round_finished` |
| Practice | `round_fetched`, `card_swiped`, `swipe_undone`, `check_answered`, `practice_goal_reached` |
| End cards | `end_card_shown`, `end_card_swiped` (card, place, word count, "+N more" chip) |
| Practice more page | `practice_more_shown`, `practice_more_minutes_picked`, `practice_more_tapped` (`changed`), `practice_stopped_today` |
| Word info line | `word_info_seen` (once per card per app run) |
| My plan | `plan_tab_opened`, `plan_deck_tapped`, `plan_add_deck_tapped`, `practice_button_tapped`, `plan_order_saved`, `plan_deck_removed` |
| The mic | `voice_started`, `voice_written`, `voice_cancelled`, `voice_failed` (with the reason) |
| Kai tab | `kai_tab_opened`, `kai_opener_loaded`, `kai_message_sent`, `kai_notice_shown`, `kai_notice_answered`, `kai_translation_set` |
| Decks and words | `deck_asked`, `deck_ready`, `deck_failed`, `deck_pictures_done`, `deck_removed`, `word_added`, `card_removed`, `card_restored` |
| Widget, reminder, rating | `widget_added`, `widget_tapped`, `widget_card_closed`, `notification_*`, `review_prompt_shown` |
| Profile | `practice_minutes_set`, `app_language_set`, `sounds_set`, `account_deleted` |

Not measured yet: Kai chat step 1 (the daily note; not on `v2` yet, its events come with it), surveys (their own
change).

**Person properties** (filter or break down any chart by them): `goal` (the reason), `level`, `cefr`,
`learning_language`, `native_language`, `daily_minutes`, `app_language`, `app_language_choice`, `platform`,
`app_version`, `app_build`, `has_widget`. Set when the profile is saved at the end of onboarding, and kept up to date
when the profile is read or changed.

**Screen recordings:** every session of a `preview` build (TestFlight, the APK on lockwords.io) is recorded from app start, never the store version (PostHog Session replay; text boxes
and chat bubbles hidden). In PostHog: Session replay, or open a person and see all their recordings.

## The 3 funnels to make in PostHog

### 1. Onboarding: install to day 2
A funnel for one person, in this order (conversion window 3 days):
1. (not `app_opened`: a person made by Delete account never had one)
2. `onboarding_intro_card` with `card` = 0 (the welcome screen)
3. `onboarding_step_done` with `step` = `learning`
4. `onboarding_step_done` with `step` = `speaks`
5. `onboarding_step_done` with `step` = `level`
6. `onboarding_step_done` with `step` = `goal`
7. `promise_shown`
8. `onboarding_step_done` with `step` = `promise`
9. `plan_made`
10. `first_round_started`
11. `tutorial_step_done` with `step` = 5 (the tutorial finished; a funnel of `tutorial_step_done` steps 1 to 5 shows
    which step loses people, and the average `seconds` per step shows which one is hard)
12. `first_round_finished`

For day 2, a Retention chart: first event `first_round_finished`, return event `card_swiped`, by day.
Brand-new learners skip the word test, so it is not a step here; a second funnel filtered to `level` ≠ `brand_new` with
`onboarding_step_done` `step` = `word_test` after the level shows the word test's drop.

### 2. First-week retention by reason
Retention chart: first event `onboarding_finished`, return event `practice_goal_reached` (a real practice day), daily,
7 days. Break down by the person property `goal` (travel, work, exam, …). A copy broken down by `level` or
`learning_language`.

### 3. Practice-more uptake
Funnel: `practice_goal_reached` → `practice_more_shown` → `practice_more_tapped` (`from` = `more`) → the next
`practice_goal_reached` with `extra` = true (did they finish the extra minutes?). Also:
- Trends: `practice_more_tapped` broken down by `minutes` (2, 3, 4) and by `changed` (kept the pick or changed it).
- `practice_stopped_today` against `practice_more_tapped`: who stops and who goes on.
- `end_card_shown` against `end_card_swiped`, by `card`: do people go through the end cards.
