# Analytics events

We use **PostHog** (EU cloud). The app sends events; Hamid reads them through the PostHog MCP.
This file is the full list. The same list as code: `apps/mobile/src/analytics/events.ts` (a call can only use a name from there).

## Rules
- Names: `object_action`, lowercase, past tense (`card_swiped`, `deck_ready`). Context goes in properties.
- One module sends everything: `apps/mobile/src/analytics/` (`track`, `identify`, `setPerson`, `reset`). No screen calls PostHog itself.
- Events are sent from the few places everything passes through: the api client (`src/api/client.ts`), the root layout, and a few stores. Not from every screen.
- **On** in a release build that talks to the cloud server (iPhone, Android, the web app). **Off** in Jest, in a dev build, and in any build that talks to a local server (Maestro, the browser tests). `EXPO_PUBLIC_ANALYTICS=on` turns it on in a dev build; `=off` turns it off anywhere.
- **Screen recording** (session replay, 2026-12-11, `openspec/changes/b19-session-replay`): the iPhone and Android app record the screen in builds on the `preview` update channel (TestFlight, the APK on lockwords.io). **The store version (`production`) does not record** (Hamid, 2026-12-15), and the web app never did. Native plugin `@posthog/react-native-plugin`. Nothing is hidden since 2026-12-14 (Hamid: "don't hide anything"): text boxes, chat bubbles, Kai's lines and every text show. Before it, iPhone recordings showed every text as a black box. Not recorded: console logs, network calls. Watch them in PostHog under Session replay, or filter by person. The project keeps all sessions today (no sample rate).
- Analytics never blocks the screen and never throws. PostHog keeps a queue on the phone and sends in the background, also after the phone was offline.
- A change that adds an event adds it to `events.ts`, to this file, and to a Jest test.

## Never sent
- What the learner typed (a message to Kai, a sentence, a deck topic, a typed goal, a spelled word).
- Their name, job, email, or any token.
- Kai's lines.
- The text of a word. Words and decks go as **ids only** (`card_id`, `deck_id`).
- A language typed in the "Other" box. It is sent as `other`, in every event and on the person. A listed language is sent as its code (`es`, `zh-Hant`).
- The body of a server error. Only the status and the route name.

`src/analytics/clean.ts` checks every event again before it leaves: a field named `text`, `name`, `sentence`, `message`, `word`, `topic`, `token`, `email` (and more) is dropped, and so is any list or object.

## Who (the person)
- The id is the **Supabase user id** (a guest account). Set once after sign-in (`identify`, in `src/auth/boot.ts`).
- **Delete account** calls `reset()`: the next guest is a new person (`src/profile/delete-account.ts`).
- Events before sign-in (the first seconds of a fresh install) belong to an anonymous id. PostHog joins them to the person at `identify`.

Person properties:

| Property | Type | Example | Set when |
|---|---|---|---|
| `learning_language` | text | `es` (a typed language: `other`) | profile saved or read |
| `native_language` | text | `fa` | profile saved or read |
| `level` | text | `beginner` | profile saved or read |
| `cefr` | text or null | `A2` | profile saved or read |
| `goal` | text | `travel` | profile saved or read |
| `language_apps` | text | `none`, `one`, `two_or_three`, `four_or_more` | profile saved or read (onboarding, "How many language apps are on your phone?"; none for learners from before 2026-12-15) |
| `would_pay` | text | `yes`, `maybe`, `already_pays`, `no` | profile saved or read (onboarding, "Would you pay for an app that does only one thing: grow your vocabulary?"; the same) |
| `daily_minutes` | number | `4` | profile saved, read, or changed (b20: the daily minimum; replaced `words_per_day`) |
| `plan` | text | `free` | free-limits: `free`, `trial` or `pro`, each time `GET /v1/access` answers |
| `app_language` | text | `fa` | app start, and when the app's language changes |
| `app_language_choice` | `native`, `target` or null | `native` | profile read, or changed on Profile |
| `app_version` | text | `1.0.0` | app start |
| `app_build` | text | `18` | app start |
| `platform` | `ios`, `android`, `web` | `ios` | app start |
| `has_widget` | true | `true` | a widget was found on the phone |
| `$internal_or_test_user` | true or false | `true` | a phone of our own team, or a simulator (see "Our own team" below) |
| `update_id` | text or null | `0193…` (an EAS Update id) | app start, on a phone build (`updates/ota.ts`; docs/ota-updates.md) |
| `update_channel` | `preview`, `production` or null | `preview` | app start, on a phone build |
| `update_embedded` | true or false | `false` (true = the code built into the app, no update yet) | app start, on a phone build |

PostHog also adds its own properties to every event (`$app_version`, `$app_build`, `$os_name`, `$os_version`, `$device_type`, the country from the IP address).

## The events
"Client" = `apps/mobile/src/api/client.ts`, sent after the server said yes. Paths are inside `apps/mobile/src/`.

### The app
| Event | Fired when | Properties (type, example) | Where |
|---|---|---|---|
| `app_opened` | the app starts | none | `analytics/start.ts` |
| `app_foregrounded` | the app comes back to the front | none | `analytics/watch.ts` `watchAppState` |
| `app_backgrounded` | the app leaves the front | none | `analytics/watch.ts` `watchAppState` |
| `screen` | the route changes | `route` (text, `/review`, `/deck/:id`, `/onboarding/goal`). Ids are taken out. | `analytics/watch.ts` `useScreenTracking`, called by `app/_layout.tsx` |
| `app_error` | a JS error nobody caught | `error_message` (text, 200 letters at most), `stack` (text, top 3 lines), `fatal` (true/false) | `analytics/watch.ts` `watchErrors` |
| `server_error` | the server answered with an error (4xx, 5xx) | `status` (number, `500`), `route` (text, `/v1/cards/:id/swipe`), `method` (text, `POST`). "No plan yet" (404) is not sent. | Client, `onResponse` |
| `network_error` | a call never reached the server | `route` (text), `method` (text) | Client, `onError` |
| `app_update_downloaded` | an over-the-air update finished downloading; the phone uses it at its next start | `update_id` (text) | `updates/ota.ts` `reportUpdates`, called by `analytics/start.ts` |

### Onboarding
| Event | Fired when | Properties (type, example) | Where |
|---|---|---|---|
| `onboarding_language_guess` | once, at the first start of a fresh install, when the app guesses the learner's language (b20) | `guess` (text, a language code: `fa`), `from` (`phone`, `region_and_time` or `none` = no clear guess, English) | `i18n/app-language.ts` `loadAppLanguage` |
| `onboarding_intro_card` | the welcome screen or an intro card is shown | `card` (number: `0` = welcome, `1` to `4` = the cards; since b20 the cards come after the two language pages) | `app/onboarding/intro.tsx` |
| `onboarding_app_language_pick` | Continue on "Keep going in …?" after the level (b20) | `pick` (`native` = keep the own language, `target` = switch to the learned one), `suggested` (what the level picked at the start) | `app/onboarding/app-language.tsx` |
| `onboarding_step_done` | an onboarding question is answered | `step` (`learning`, `speaks`, `level`, `app_language`, `word_test`, `goal`, `exam`, `language_apps`, `would_pay`, `promise`), `value` (text: `es`, `beginner`, `target`, `B1` (the word test's CEFR), `travel`, `ielts`, `signed`; a typed language is `other`; the promise's name is never sent) | `analytics/watch.ts` `useOnboardingTracking` |
| `promise_shown` | the 2-minute promise page (O9) opens (2026-12-14) | none | `app/onboarding/minutes.tsx` |
| `word_test_started` | the word test is loaded | `language` (text, `es`) | Client `fetchWordTest` |
| `word_test_finished` | the word test gave its result | `cefr` (text, `A2`), `known_words` (number, `1200`), `out_of` (number, `5000`), `reliable` (true/false), `starting_fresh` (true/false), `fakes_ticked` (number, `1`) | Client `fetchEstimate` |
| `profile_saved` | the answers are saved (after the minutes question) | `learning_language`, `native_language`, `level`, `cefr`, `goal` (text), `known_words` (number or null), `exam` (text or null), `daily_minutes` (number, `4`), `language_apps`, `would_pay` (text) | Client `saveProfile` |
| `onboarding_kai_turn` | Kai asked his next onboarding question | `turn` (number of lines so far, `2`), `done` (true/false) | Client `kaiOnboarding` |
| `onboarding_kai_answered` | the learner answered Kai in the onboarding chat (2026-12-15) | `question` (`name` or `question`), `how` (`tap`, `typed`, `voice`) | `app/onboarding/kai.tsx` |
| `plan_started` | the app asked for the plan | none | Client `startPlan` |
| `plan_made` | the plan is ready | `seconds` (number, `45`) | Client `fetchPlanStatus` |
| `plan_failed` | the plan could not be made | `seconds` (number) | Client `fetchPlanStatus` |
| `onboarding_finished` | onboarding is marked finished on the phone | none | `analytics/watch.ts` `useOnboardingTracking` |
| `first_round_started` | the very first round opens | `items` (number, `8`) | `review/first-round.ts` |
| `first_round_finished` | the very first round is over (said once per install) | none | `review/intro.ts` `markIntroDone` |
| `tutorial_step_shown` | a step of the first-round tutorial shows (Figma T1 to T5, 2026-12-14) | `step` (number, 1 to 5: tap, swipe left, swipe right, swipe up, Undo) | `analytics/tutorial.ts`, called by `app/review/round.tsx` |
| `tutorial_step_done` | that step is done (the next one shows, or Undo ends the tutorial after step 5) | `step` (number), `seconds` (number, one decimal: from the step showing to it being done) | `analytics/tutorial.ts` |

### Review
| Event | Fired when | Properties (type, example) | Where |
|---|---|---|---|
| `round_fetched` | a round is loaded | `source` (`today`, `next` = Continue, `more` = 5 more words, `deck`, `widget`), `items`, `cards`, `checks`, `new_cards` (numbers), `can_continue` (true/false/null) | Client `fetchRoundItems`, `nextRound`, `learnMore`, `fetchRound` |
| `card_swiped` | a swipe is saved | `card_id` (text), `direction` (`got_it`, `hard`, `too_easy`), `stage` (number 0 to 5, after the swipe), `stage_before` (number), `kind` (`new` or `review`), `again` (true = it comes back today), `replaced` (true = a Too easy word got a new word) | Client `swipeCard`; `stage_before` and `kind` from `analytics/watch.ts` `withRoundFacts` |
| `swipe_undone` | Undo is saved | `card_id` (text) | Client `undoSwipe` |
| `check_answered` | a practice answer is saved | `check_id` (text), `result` (`right`, `wrong`, `skip`), `stage` (number), `typed` (true for Spell it and Make a sentence), `type` (`gap`, `meaning`, `spell`, `sentence`), `card_id` (text) | Client `answerCheck`; `type` and `card_id` from `withRoundFacts` |
| `practice_goal_reached` | the learner's minutes are reached and the end cards come up (b20; it replaced `round_finished`) | `minutes` (number), `extra` (true for a "more minutes" session), `planted`, `watered` (numbers), `streak_days` (number or null) | `analytics/watch.ts` `watchRound` |
| `practice_more_tapped` | "Practice for N more minutes" (or "Practice more" on the done page) is tapped (b20) | `minutes` (number), `from` (`more` or `done`), `changed` (true/false, only from the more page: the learner tapped another number first; false = the kept pick) | Review tab |
| `practice_more_shown` | the practice more page opens (2026-12-14) | `left` (number, free-limits: the free minutes left; only for a limited learner, else none) | Review tab `MorePage` |
| `free_limit_reached` | free-limits: the out-of-minutes page shows | `minutes_used` (number, today's session minutes), `from` (`more_page`, `practice_button`, `done_page`, `app_open`) | Review tab |
| `upgrade_tapped` | free-limits: a "Try Pro" button or link is tapped | `from` (`minutes_used` = the out-of-minutes button, `minutes_link` = the link on the practice more page, `done_link` = the link on "See you tomorrow") | `paywall/open.ts` |
| `practice_more_minutes_picked` | a tap on 2 · 4 · 6 that changes the pick (2026-12-14) | `minutes` (number, the new pick), `before` (number) | Review tab `MorePage` |
| `end_card_shown` | an end card shows (2026-12-14) | `card` (`celebrate`, `planted`, `watered`), `index`, `of` (numbers: its place and how many cards), `word_count` (the card's words, 0 on the celebration), `more_chip` (true = "+N more" shows), `day_one` (the Day 1 card), `streak_days` (number or null) | `analytics/watch.ts` `watchEndCards` |
| `end_card_swiped` | an end card is swiped or tapped away (2026-12-14) | `card`, `index`, `of` | `analytics/watch.ts` `watchEndCards` |
| `word_info_seen` | the word info line shows on a turned card, once per card per app run (2026-12-14) | `card_id` (text), `parts` (number, 1 to 3), `level` (text, `B1`, or null) | `analytics/seen.ts`, called by `review/flashcard.tsx` |
| `practice_stopped_today` | "I'm done for today" is tapped (b20) | `minutes` (number) | Review tab |
| `sentence_made` | a Make a sentence answer came back (the Use it page) | `card_id` (text), `good` (true/false), `moved_up` (true/false), `stage` (number) | Client `useIt` |
| `word_question_asked` | a question about a word was answered | `card_id` (text) | Client `askAboutWord` |
| `card_restored` | a Too easy word is brought back | `card_id` (text) | Client `restoreCard` |
| `card_removed` | a word is removed | `card_id` (text) | Client `removeCard` |

### Kai
| Event | Fired when | Properties (type, example) | Where |
|---|---|---|---|
| `kai_tab_opened` | the Kai tab opens | none | Client `kaiTabOpened` |
| `kai_opener_loaded` | Kai's opener of the day is loaded (also when it is read ahead at app start) | `kind` (text or null, `quiz`), `answered` (true/false/null), `note_kind` (only for a note: `close_word`, `idiom`, …, `safe`) | Client `fetchKaiOpener` |
| `kai_note_shown` | the Kai tab shows today's note (once per note, also over a restart) | `note_kind` (text), `asks` (true when the note asks for a sentence) | `noteShown` in `src/kai-tab/dot.ts` |
| `kai_dot_shown` | the dot is put on the Kai tab | `why` (`note` = today's message is ready and not read, `notice` = Kai's message after a round) | the tab layout |
| `kai_message_sent` | the learner sent Kai a message | `where` (`tab`, `add_word`, `make_deck`, `card`, `notice`), `ok` (true/false), `error` (null, `too_many_messages`, `failed`), `card_id` (text, only for `card`); from the Kai tab also `how` (`tap` = an option, `typed`, `voice` = the mic wrote some of it; `voice` since 2026-12-15), `option_kind` (the tapped option's kind, when the server gave one: `example`, `sentence`, `gap`, `quiz`, `add`, `about`, `more`, `try_again`, `better_way`, `another_word`, `skip`, `go_on`, …) and `turn` (number: the turn after the day's note, when the server gave one) | Client `postKaiTurn`; the tab says how in `src/kai-tab/sent.ts` |
| `kai_sentence_judged` | Kai judged a sentence the learner wrote in the Kai tab (Kai chat step 1, part B, 2026-12-14) | `good` (true/false), `counted` (true when it counted as a review) | Client `postKaiTurn` |
| `kai_chat_closed` | Kai closed the talk after the note (its answer has the one option "Keep going") | `turns` (number, or null from a server that gave none) | Client `postKaiTurn` |
| `kai_chat_went_on` | the learner tapped "Keep going" | none | Client `postKaiTurn` |
| `kai_notice_shown` | Kai's message (too easy, too hard, or b20's first-round message) is opened | `notice_id` (text), `kind` (`easy`, `hard` or `fit`), `first_round` (true or false; b20-level-fit) | Client `seenKaiNotice` |
| `kai_notice_answered` | the learner answered Kai's message | `notice_id` (text), `answer` (`ok`, `yes`, `no`) | Client `replyKaiNotice`, `answerKaiNotice` |
| `kai_translation_set` | the translation switch is changed | `on` (true/false) | Client `setKaiTranslation` |
| `plan_change_started` | Kai started to change the plan | `change_id` (text), `source` (`kai` = a chat message, `notice` = a yes to Kai's message) | Client `postKaiTurn`, `replyKaiNotice` |
| `plan_change_finished` | a plan change ended (said once) | `change_id` (text), `state` (`done`, `failed`) | Client `fetchPlanChange` |

### The mic (2026-12-15)
Counted in every chat box. Never what was said. `where`: `kai` (the Kai tab), `onboarding` (the onboarding chat), `use_it` (the Use it page), `sentence` (Make a sentence on a card).

| Event | Fired when | Properties (type, example) | Where |
|---|---|---|---|
| `voice_started` | the mic was tapped and may be used: recording starts | `where` | `components/chat/composer.tsx` |
| `voice_written` | the words are in the box | `where`, `seconds` (number, `2.4`: how long the writing took) | the same |
| `voice_cancelled` | X: the recording is thrown away | `where` | the same |
| `voice_failed` | no words came | `where`, `reason` (`no_permission` = the mic is not allowed, `no_mic`, `not_recorded`, `heard_nothing`, `not_written` = the server or the connection) | the same |

### Decks and words
| Event | Fired when | Properties (type, example) | Where |
|---|---|---|---|
| `deck_asked` | the learner asked for a deck of their own | `deck_id` (text) | Client `proposeDeck` |
| `deck_ready` | the deck's words are made | `deck_id` (text), `word_count` (number, `20`), `seconds` (number, `35`) | Client `generateDeck` |
| `deck_failed` | the deck could not be made | `deck_id` (text), `seconds` (number) | Client `generateDeck` |
| `deck_pictures_done` | the wait for a deck's pictures ended | `deck_id` (text), `status` (`ready`, `failed`, `making` = gave up waiting), `pictures` (number), `seconds` (number) | Client `waitForPictures` |
| `deck_removed` | a deck is removed | `deck_id` (text) | Client `removeDeck` |
| `plan_deck_removed` | a deck is taken out of the plan | `deck_id` (text) | Client `removePlanDeck` |
| `plan_order_saved` | the order of the plan is changed | `decks` (number, `40`) | Client `savePlanOrder` |
| `word_added` | a word from Kai is added to a deck | `source` (`kai`), `count` (number of words asked), `already` (number that were there before), `deck_id` (text or null) | Client `addKaiWord`, `addKaiWords` |

### Widget
| Event | Fired when | Properties (type, example) | Where |
|---|---|---|---|
| `widget_added` | the app finds a Lockwords widget on the phone for the first time (iOS) | `lock` (true/false), `home` (true/false) | Client `widgetAdded`, called by `widgets/installed.ts` |
| `widget_card_closed` | the widget card on Review is closed | none | Client `closeWidgetCard` |
| `widget_tapped` | a word on the widget opened the app | none | `app/_layout.tsx` |
| `practice_button_tapped` | the floating Practice button on My plan or a deck page was tapped (b20) | `from` (`plan`, `deck`) | `decks/practice-button.tsx` |

### My plan
| Event | Fired when | Properties (type, example) | Where |
|---|---|---|---|
| `plan_tab_opened` | My plan shows (each time; 2026-12-14) | `decks` (number of decks read before, or null the first time) | `app/(tabs)/decks.tsx` |
| `plan_deck_tapped` | a deck row is tapped (2026-12-14) | `deck_id` (text), `position` (number, from 0), `kind` (`plan`, `own`, `random`), `state` (`skeleton`, `preparing`, `ready`), `started` (true/false) | `app/(tabs)/decks.tsx` |
| `plan_add_deck_tapped` | "Add your own deck" is tapped (2026-12-14) | none | `app/(tabs)/decks.tsx` |

### Profile
| Event | Fired when | Properties (type, example) | Where |
|---|---|---|---|
| `practice_minutes_set` | the daily minimum is changed on Profile (b20) | `daily_minutes` (number, `2`) | Client `saveDailyMinutes` |
| `app_language_set` | the app language is changed on Profile | `choice` (`native`, `target`) | Client `saveAppLanguage` |
| `sounds_set` | the "Sounds and vibration" switch is changed | `on` (true/false) | `feel/setting.ts` `setFeelOn` |
| `account_deleted` | the account is deleted | none | Client `deleteMe` |
| `logged_out` | the learner logs out on Profile | none | `profile/delete-account.ts` `logOut` |

### Log in (2026-12-14, openspec `login-apple-google-email`)
No email, no name and no token is ever sent.
| Event | Fired when | Properties (type, example) | Where |
|---|---|---|---|
| `login_page_shown` | the log in page opens | `from` (`welcome`, `profile`, `after_purchase`, `daily_ask`) | `app/login.tsx` |
| `login_started` | a way is tapped (email: when the first code is asked for) | `method` (`apple`, `google`, `email`) | `app/login.tsx`, `app/login-email.tsx` |
| `login_done` | the learner is logged in | `method`; `result` (`linked`: the guest kept its progress; `switched`: a saved account came back) | `auth/login-deps.ts` `trackResult` |
| `login_failed` | a try ends without a login | `method`; `reason` (`cancelled`, `network`, `code_wrong`, `too_many`, `email_bad`, `not_ready`, `other`) | `auth/login-deps.ts` `trackResult` |
| `login_ask_shown` | the app asks a guest to log in | `from` (`after_purchase`, `daily_ask`) | `auth/save-ask-popup.tsx` |
| `login_ask_answered` | the learner answers Kai's daily pop-up | `from` (`daily_ask`); `answer` (`log_in`, `not_now`) | `auth/save-ask-popup.tsx` |

### Notifications and the rating prompt
Fired from `src/notifications/sync.ts` and `src/rate/ask.ts` (build 18). `kind` is `word` (the daily word reminder); `in_hours` is not sent yet.

| Event | Fired when | Properties |
|---|---|---|
| `notification_permission_asked` | the app asks to send notifications | none |
| `notification_permission_answered` | the learner answered | `granted` (true/false) |
| `notification_scheduled` | a notification is planned | `kind` (text), `in_hours` (number) |
| `notification_opened` | a notification opened the app | `kind` (text) |
| `review_prompt_shown` | the App Store rating prompt was asked for (never shown in TestFlight) | `reason` (text: `first_round` after the Day 1 card, `day_one_again` after the next goal that day, `regular` the 60-day rule) |

## How to query (for Hamid, with the PostHog MCP)
Ask in plain words. These are the events and properties behind each question.

| Question | Use |
|---|---|
| **Onboarding funnel:** where do people stop? | See `docs/analytics.md`, funnel 1. |
| How long does the plan take? | `plan_made`, average and 90th percentile of `seconds`. Failures: count of `plan_failed`. |
| **Day-1 retention** | Retention chart: first event `onboarding_finished`, return event `card_swiped` (or `app_opened`), by day. Day 1 = came back the next day. |
| Day-7 retention by language or level | The same chart, broken down by the person property `learning_language` or `level`. |
| **Swipes per day** | `card_swiped`, total count per day. Per person: count divided by unique users. |
| **Too easy rate** | `card_swiped` where `direction` = `too_easy`, divided by all `card_swiped`. Only new words: add `kind` = `new`. |
| Hard rate by stage | `card_swiped` where `direction` = `hard`, broken down by `stage_before`. |
| **Practice accuracy** | `check_answered`: `result` = `right` divided by `right` + `wrong`. Break down by `type` (`gap`, `meaning`, `spell`, `sentence`). Skip rate: `result` = `skip` divided by all. |
| Goals per day | `practice_goal_reached`, count per day and per user; `extra` = more minutes after the goal. Average `planted` and `watered`. |
| **Does the note pull people in?** | Funnel `kai_dot_shown` (`why` = `note`) → `kai_tab_opened` → `kai_note_shown` → `kai_message_sent`, per day. Break `kai_note_shown` down by `note_kind`. Compare with the days before with `scripts/kai-compare.ts` (database). |
| **Kai use** | `kai_tab_opened` (unique users per day), `kai_message_sent` (count, by `where`). Share of active users who wrote to Kai: unique users of `kai_message_sent` divided by unique users of `app_opened`. |
| **Does the talk go on after the note?** | Turns per chat: `kai_message_sent` with `turn`, the highest `turn` per user and day. Taps or typing: break `kai_message_sent` down by `how`, and taps by `option_kind`. Sentences: `kai_sentence_judged` (count, share with `good`). The stop: `kai_chat_went_on` divided by `kai_chat_closed`; if most go on, the closing comes too early. |
| Does Kai fail? | `kai_message_sent` where `ok` = false, by `error`. |
| Own decks | `deck_asked` → `deck_ready` funnel; `deck_ready` average `seconds`; `deck_failed` count. |
| Widget | Unique users of `widget_added` divided by unique users of `onboarding_finished`. Use: `widget_tapped` per day. |
| **Voice, typed or tapped in the Kai chat** | `kai_message_sent` by `how`. How often the mic fails: `voice_failed` divided by `voice_started`, by `reason`. |
| What breaks? | `app_error` by `error_message`; `server_error` by `route` and `status`; `network_error` by `route`. |
| Which screens are used? | `screen`, broken down by `route`. |

The project id is `POSTHOG_PROJECT_ID` in `~/.config/lockwords/secrets.env`. The data is in the EU cloud (`eu.posthog.com`).

## Our own team (2026-12-15)
Our phones must not be in the charts. One tap per phone:
1. On the phone, open this link (send it to yourself in a chat or a note and tap it, or type it in Safari): `lockwords://review?team=on`. The app opens on Practice. That is all; nothing shows. `?team=off` turns it off.
2. From then on every person on that phone gets `$internal_or_test_user` = true, also after Delete account (and, on an iPhone, after a reinstall). Simulators and emulators get it by themselves. Code: `analytics/team.ts`.
3. PostHog's own group **"Internal / Test users"** reads that property. In a chart, turn on **"Filter out internal and test users"**. The charts of `scripts/posthog.mjs` have it on.

People from before this (no link tapped): `npm run posthog -- mark-team <person id…>`. PostHog keeps the mark for a person's later events; the group leaves out the whole person.
**Apple's test phones** are in the same group, by their city (Cupertino): Apple opens every TestFlight build for about 4 minutes and stops in onboarding. They were 14 of the first 42 people (4 of them have no city, so these 4 need `mark-team`).

## The paywall (sent by the app since `feature/paywall-v3`)
Names for `openspec/changes/paywall-v3`. They replace the draft names in its proposal. With these, "who pays, by what they said in onboarding" is one funnel: `onboarding_finished` → `paywall_shown` → `trial_started` → `rc_trial_converted_event`, split by the person property `would_pay` (the dashboard "Lockwords · Paying" is ready for them).

Sent by the app:

| Event | Fired when | Properties |
|---|---|---|
| `paywall_shown` | the paywall opens | `from` (what opened it: `minutes_used` = the button on "today's free minutes are used", `minutes_link` = the link on "practice more", `done_link` = the link on "See you tomorrow", `first_round` = by itself after the first round) |
| `paywall_step_shown` | a step shows | `step` (1 = what you get, 2 = the free week), `from` |
| `paywall_continue_tapped` | Continue on step 1 | none |
| `paywall_reminder_set` | the reminder switch on step 2 is changed | `on` (true/false) |
| `paywall_trial_tapped` | the buy button ("Start my free week", or "Get Lockwords Pro"): the store's sheet opens | `product` (the store's product id), `trial` (free days were offered) |
| `trial_started` | the store said yes and a free week began | `product`, `price` (number), `currency` (`USD`), `from` |
| `purchase_done` | the store said yes with no free week (it was used before) | `product`, `price`, `currency`, `from` |
| `purchase_cancelled` | the learner closed the store's sheet | `product` |
| `purchase_failed` | the store or RevenueCat gave an error | `product`, `reason` (`offline`, `not_allowed`, `store`, `not_ready`, `waiting` = a parent has to approve, `other`; never the store's text); `product` is null when Restore failed |
| `purchase_restored` | Restore was tapped | `found` (true/false) |
| `paywall_closed` | X, with nothing bought | `step`, `from` |

Person properties with them: `plan` (`free`, `trial`, `pro`), kept up to date from RevenueCat's customer info.

Sent by RevenueCat (its PostHog integration, switched on in RevenueCat's dashboard). The app cannot see these: they happen while it is closed.

| Event | Meaning |
|---|---|
| `rc_trial_started_event` | the free week began (compare with `trial_started`) |
| `rc_trial_converted_event` | the free week ended and the first payment came: **paid** |
| `rc_trial_cancelled_event` | cancelled during the free week |
| `rc_initial_purchase_event` | paid with no free week |
| `rc_renewal_event` | paid again |
| `rc_cancellation_event` | turned off the renewal, or got the money back |
| `rc_expiration_event` | Pro ended |

Must be true in the build, or the two halves are two people:
- RevenueCat's app user id is the **Supabase user id**, the same id as in `identify` (`auth/boot.ts`). After a log in that switches the account, call RevenueCat's log in too.
- Set RevenueCat's customer attribute `$posthogUserId` to the same id too (it is what the integration reads first).
- In the integration choose the **EU** region and give the project's public key. The names above are RevenueCat's defaults (its docs, read 2026-12-15). Money comes in USD.
- Sandbox purchases (TestFlight) need their own key in the integration. Leave it empty, or test purchases count as paid.
- RevenueCat keeps `rc_subscription_status` on the person (`trial`, `active`, `cancelled`, …).

## Checked against the real data (2026-12-15)
42 people, 5 days. What was found:
- **Arrive with all their properties:** every event not named below. No `server_error` or `network_error` misses the phone's system (`$os_name`). The property is called `route`, not `path`: asking for `properties.path` gives empty rows.
- **`kai_message_sent` with no `how`:** 22 of 31. All from builds 4 to 27, from before `how` existed. Nothing is missing on newer builds.
- **Never arrived, and cannot:** `deck_asked`, `deck_removed`, `card_restored`. No screen calls them since V2 (a deck is asked for in the Kai chat: `kai_message_sent` with `where` = `make_deck`, then `deck_ready`).
- **Never arrived, nobody did it yet:** `app_error`, `app_update_downloaded`, `plan_failed`, `deck_failed`, `plan_order_saved`, `plan_deck_removed`, `card_removed`, `sentence_made`, `word_question_asked`, `practice_minutes_set`, `app_language_set`, `sounds_set`, `logged_out`, `notification_opened` (84 were planned), `kai_sentence_judged`, `kai_chat_closed`, `kai_chat_went_on`. Their code is there and has tests, but they are not proven in the real app.
- **`kai_note_shown`:** not yet. It counts only a note about a learned word; until now every daily message was another kind (`teach_word`, `fun_fact`, `yesterday`). `kai_dot_shown` with `why` = `note` is for any daily message, so do not divide one by the other.
- **Four 401s on every fresh install** (`/v1/plan`, `/v1/kai/notice`, `/v1/kai/opener`, `/v1/kai/chat`; 141 of the 168 `server_error` rows were 401): the tabs are the app's start route, and they read ahead before they send a new learner to onboarding, when no guest was signed in yet. Harmless. Fixed: the tabs wait until onboarding is finished, and a 401 for a call with no login is not counted. A 401 **with** a login still is.
- **Counted two or three times in one moment:** `practice_more_shown`, `kai_dot_shown`. The tabs are mounted twice after onboarding. Fixed for these two (`trackOneCopy`).
- **No platform and version after Delete account:** they were set once per app start. Fixed (`reset` keeps what belongs to the phone).
- **Guests and log in:** right. Each person has one anonymous id joined to one user id. A log in that links keeps the same person (seen once, Apple). A log in to a saved account goes on as that account's person (read in the code; not seen in the data yet). Delete account and log out start a new person on purpose, so one phone can be several people.
- **A person's answers are kept as they were at the event.** At `app_opened` of a new install `level` is still empty. Split charts must start at `onboarding_finished`.

## Not built yet
- **Server events.** The server sends nothing to PostHog. Good ones for later: plan made or failed (with the model and the seconds), deck pictures failed, a model call failed, a Kai turn refused. Until then the app's `plan_failed`, `deck_failed`, `deck_pictures_done` and `server_error` show the same from the phone's side.
- The paywall: the list is ready, see "The paywall" below.

## Counted on the server: the Kai tab (table `kai_events`, not PostHog)
The server counts these itself (`docs/v2/contract.md` 13e). No line of Kai or the learner is in an event. Read them with `npx tsx scripts/kai-events.ts [--days 7]`.

| Event | When | Details |
|---|---|---|
| `tab_opened` | the app says the Kai tab opened | none |
| `opener_shown` | the day's message is saved | `kind`, and `noteKind` for a note |
| `opener_answered` | the learner taps or types after it | `kind`, `how` = `tapped` / `typed` |
| `note_checked` | once per daily note (Kai chat step 1, 2026-12-14) | `kind`, `verdict` = `pass` / `rewritten` / `fallback`, `tries` |
| `note_read` | the first time a note is read (the Kai tab opens) | `kind` |
| `option_tapped` | the learner taps an option in the Kai tab (part B, 2026-12-14) | `kind` (`example`, `sentence`, `gap`, `quiz`, `add`, `about`, `more`, `try_again`, `better_way`, `another_word`, `skip`, `go_on`, `practice`, `answer`, `gap_word`; `model` = the model wrote it; `old` = a line from before) |
| `sentence_judged` | Kai judged a sentence the learner wrote in the Kai tab | `good`, `counted` |
| `chat_closed` | Kai closed the talk after the note | `turns` |
| `word_added`, `deck_made`, `taught` | as before | see the contract |

Two more scripts read the database for the Kai chat (reads only):
- `npx tsx scripts/kai-compare.ts [--from 2026-12-01 --to 2026-12-14]`: the five numbers per day (learners who opened the Kai tab, daily messages made and answered, learner lines per learner, sentences that counted, own questions), the same way before and after a deploy.
- `npx tsx scripts/kai-notes-report.ts [--days 7 --read 20 --native fa]`: per level and kind, how many notes passed the fact check, were written again or fell back to the safe note, and notes to read.
