# V2 end-to-end test report (iOS)

Kept by the End-to-end tests session. Newest round first: round 4 (2026-12-05), round 2 (2026-12-03), then the first night (2026-12-02).

## Round 4 (2026-12-05): the endless Review stack (`docs/v2/round-4.md`, #165)

### In short
- **First full pass on the round-4 app: 19 of 26 iOS flows green.** The 7 that failed: 2 real app bugs (fixed in #167), and 5 flows that still used the old screens (updated). **Then a fresh full pass on `v2` at `0fa418c` (with #166, #167, #168): 26 of 26 green, in one run.** Jest 880/880, server unit 557/557, database 197/197, typecheck and lint clean on the same head.
- 26 flows run, 1 quarantined (`review-next-day`, below).
- TestFlight build 5 from the `v2` head: **build 5**, from `0fa418c`, uploaded 2026-12-05. Internal group `dailydoses` only.
- Video: `/private/tmp/lockwords-r4-videos/r4-endless-review-kai-message.mp4` (2 min 39 s): a whole round, the round card with confetti, a swipe into the next round, Kai's message → chat → back into the next round.

### Found and fixed
- **The widget did not get its hard words when a round ended** (flow `lock-widgets`). Rounds inside the Review tab: #166. The first round, which runs full screen: #167.
- **Kai's message answered from the Decks Kai button stayed on Review** (flow `kai-notice-no`). Back on Review the tab still said "Kai has a message for you", with nothing behind it. Fixed in #167: Review reads the message again when it comes into view, and starts the next round when it is gone.

### What the flows check now
| Rule | Flow |
|---|---|
| No Start, Done or Continue screens, no "N words left"; the round card ("Round done", counts, SWIPE TO CONTINUE) ends each round | `first-run`, `review-round`, `review-continue`, `onboarding-resume-plan-box` |
| A tap or swipe on the round card starts the next round, again and again | `review-continue`, `decks-next-deck`, `use-it-rules` |
| The widget card waits on the empty stack once a day; "I set it up" starts the next round | `first-run`, `lock-widgets` |
| The round's hard word is on the widget right after the round | `lock-widgets` |
| Kai's message on the empty stack ("Show message", no Later); step 1 tells, step 2 asks; Yes changes the plan | `kai-notice` |
| Step 2 answered No from the Decks Kai button: "OK, we keep going.", no dot, no message left on Review | `kai-notice-no` |
| The dev user id is on the empty stack (not on the round card) | `delete-account`, `guest-login`, `v1-learner` |

### Not tested in round 4
- `review-next-day` (quarantined): round 4 keeps the open round on the phone per phone day. The flow moves only the server's clock, so the phone still sees the same day. The next-day rules are covered by the server tests.
- The Android flows (`*.android.yaml`): the Android session updates them.
- The upload warns that the widget's build number (`CFBundleVersion` 1) does not match the app's (5). Build 4 had the same warning; `docs/testflight.md` says the script sets both. TestFlight takes the build.
- Maestro does not always list the "SWIPE TO CONTINUE" line inside the labelled round card. `review-round` reads the card's label ("… Next round") instead; `first-run` still checks the line.

## Round 2 (2026-12-03): Hamid's changes after build 2

### In short
- **Last full pass on `v2` at `27b78d8` (after the fixes #141, #142, #143 and the sharper flows #146): 27 of 27 iOS flows green, in one run.** All unit and database tests green there too.
- The first round-2 pass on `348620a` was also 27 of 27. Join then found three real bugs by hand on `348620a` that the flows did not catch: Kai's fixed lines in English for a Persian learner (an old kept script missed the new lines; fixed in #142), "Show me an example" answered with the card's own example (#143), and the Kai line on "All cards done" only after a tab switch (#141). #146 sharpens the flows so the last two would be caught; the first one cannot be seen with the stand-in AI (it answers fixed lines in English for every language), and #142 brings a database test and 9 unit tests for it.
- One server test failed about 1 in 3 on `348620a` (Kai chat options after "What changed"); it passed on `27b78d8`, and its fix #145 is on its way.
- 3 new flows: `review-continue`, `kai-notice`, `kai-notice-no`. 7 flows changed for the new rules.
- Videos of the last pass: `~/research/lockscreen-words/v2-e2e-videos-round2-final/` (26 files; `app-launch` has none).

### What the flows check now (round 2, `docs/v2/round-2.md`)
| Rule | Flow | Result |
|---|---|---|
| Continue replaces "Learn 5 more words"; Continue again and again | `review-continue`, `first-run`, `decks-next-deck` | passed |
| A next round has practice checks for the round before, then new words | `review-continue`, `review-round`, `decks-next-deck` | passed |
| A wrong practice answer is the same as Hard (today's numbers; due the next day) | `review-continue` | passed |
| Kai's notice, step 1: "Kai has something to say" on All cards done right at the round's end (a tab switch must not be needed), a dot on the Kai button, "Yes, too easy" → Kai watches | `kai-notice` | passed |
| Kai's notice, step 2: still easy → the plan changes, "What changed" card, "Show my plan" | `kai-notice` | passed |
| Kai's notice answered No: "OK, we keep going.", the dot and the line go away | `kai-notice-no` | passed |
| A picture on every deck row (no empty picture box) | `decks` | passed |
| The deck word card is the review card's back, without Make a sentence | `decks` | passed |
| "Making your plan" in one language (Persian only for the Persian beginner) | `onboarding-brand-new` | passed |
| "Give me an example" three times, and the tap option "Show me an example" twice: always a new example, never the card's own | `use-it-rules` | passed |
| Kai's goal question in the onboarding chat (the stand-in asks it) | `first-run`, `onboarding-exam` | passed |
| The widget: the how-to page, "I set it up", the address a widget tap opens (a look card) | `lock-widgets` | passed |

### Found
- **Open, real (Kai chat, stream H):** the server database test "harder: only decks that are not started change…" (`kai-plan-change.test.ts`) fails about 1 time in 3, also alone. After Kai says what changed, reading the chat again sometimes has no options, so a reopened chat may show no "Change something else" / "Show my plan". It looks like two messages saved in the same instant come back in another order. Sent to the lead.
- Flow fixes (not bugs): practice checks are skipped on the way to a word; Undo is tapped right after the swipe (a skipped practice check ends Undo); today's numbers count each word once (a Got it word answered wrong later is Hard); Too easy no longer leaves a new word waiting; the Persian plan steps are read as one label.

### Checks on `27b78d8` (the last pass)
- Jest (app): 103 suites, **822 passed**.
- Server unit tests: 68 files, **535 passed**.
- Server database tests: 39 files, **185 passed**.
- On `348620a` they were 816, 518 and 182 of 183 (the Kai chat test above).
- Typecheck app and server clean; lint clean (`npm run lint`, server `eslint src test`).
- `openspec validate --all --strict`: 33 passed. `npm run audit`: no high or critical.

### Not tested in round 2
- The gray squares of decks not started (Maestro reads no colors).
- The widget itself on the lock screen (iOS does not let a test add one); #139's turn-taking day and night is covered by its server tests (`widget-plan-night.test.ts`, in the 518).
- Android widget texts (Android).
- Real AI answers (the stand-in AI answers every model call).

---

# First night (2026-12-02)

## In short
- **Last full pass, on `v2` at `941a9da` (with #113, #124, #125, #126): 23 of 24 iOS flows green.** The one red flow found a real bug: after the app is closed at the plan box, the first round from Review started **without the tutorial** (A6). Code review fixed it in #128; on `v2` with #128 that flow and the onboarding and Review flows were run again: **all green, so 24 of 24**, and nothing is quarantined.
- An earlier full pass on `83a6389` (after #122 and #123) was 21 of 21 green.
- **Three bugs found and fixed:** a server deadlock that made "Make my plan" fail for old V1 learners (#123), and the tab names VoiceOver reads staying English after the app language switch (#122). And A6 above (#128, by Code review).
- The Maestro suite now tests **V2**: 24 iOS flows, one area tag each (`onboarding`, `review`, `decks`, `profile`, `kai`, `widget`, `platform`).
- 23 V1 flow files were removed because their screens are gone (New words tab, Progress tab, interests, chat language, trial, paywall). Each one is listed below with the V2 flow that checks the new rule.
- The flows run against a local server with the **stand-in AI** (no real model, no cost, the same answers every run).

## How it was run
- Simulator "LW New words 2" (iPhone 17, iOS 26.5), the dev build, my own Metro (8095), server (8795) and database (`lockwords_dev_v2e2e`).
- Server started with `env -u OPENAI_API_KEY -u ANTHROPIC_API_KEY`: every model call is the stand-in.
- `npm run e2e` (the runner in `scripts/e2e.sh`), the last full pass on `v2` at `941a9da` (#126) plus this branch's flows, 2026-12-02 16:54 to 18:10 (Mountain time), 24 flows in a row, under the shared heavy-run lock.
- Videos: Maestro's own recordings of the last pass, 23 files, in `~/research/lockscreen-words/v2-e2e-videos-2026-12-02-last/` on Hamid's Mac (not committed). `app-launch` records no video.

## Every flow

| Flow | Area | What it checks | Result |
|---|---|---|---|
| `first-run` | onboarding | Intro cards → languages → level → word test → goal → words a day → Kai's chat → making the plan → plan box → plan pop-up → first round (5 tutorial steps, meaning check right, gap check wrong) → Review home; a restart stays in the app | passed |
| `onboarding-exam` | onboarding | "Pass an exam" → "Which exam?" (5 choices) → 15 words a day → Kai's date question → plan box says "Ready for your IELTS on 14 March." and 15 a day | passed |
| `onboarding-brand-new` | onboarding | Persian speaker, Brand new: no word test; goal, words a day, chat buttons, plan box and tutorial in Persian; translation switch on | passed |
| `onboarding-languages` | onboarding | The language lists, a typed language, "Did you mean", the learned language blocked as own language | passed |
| `word-test-zero` | onboarding | Brand new skips the word test | passed |
| `word-test-beginner` | onboarding | Beginner: basic and intermediate pages only | passed |
| `word-test-guesser` | onboarding | Made-up words → "Were you guessing?" → an honest retry | passed |
| `word-test-advanced` | onboarding | All four pages → about 4,500 words, C1 (app text in Spanish from A2 up) | passed |
| `review-round` | review | Learn 5 more → flip, sound button, Got it, Hard, Undo, Too easy (the deck keeps 20 words: a spare took the place), Make a sentence, the one new word Too easy left, All cards done | passed |
| `review-next-day` | review | Day 2 (server clock +1): "10 new words + 1 to review", the Hard word first, then new words. Day 4: Got it words are due, a quick check comes, a swipe skips it and the word comes back as a card | passed |
| `use-it-rules` | review | Make a sentence: a weak sentence, a good one (word moves up), a follow-up question, Next card | passed |
| `card-meaning` | review | A C1 learner of Spanish: the plan made without a template; the card back shows the meaning, not the translation | passed |
| `decks` | decks | Band, strip, rows; a prepared deck's page and one card (back side, X); remove a word; a skeleton deck (no card); Edit: drag a row, swipe a deck away, the order kept after a restart | passed |
| `decks-next-deck` | decks | After the first deck's 20 words, the next deck gives the new words by itself | passed |
| `v1-learner` | decks | An old V1 learner (no plan): "Make my plan", the old deck kept right after the deck in use with its 10 learned words | passed |
| `kai-chat` | kai | Kai button → four options; translation switch; own deck (Generate); add a word → "Random words · <month>" first on Decks; a question | passed |
| `kai-plan-change` | kai | Change my plan → Harder → "What changed" card → "Show my plan" opens Decks | passed |
| `profile` | profile | Name, languages, level, words a day (→ 15, kept after a restart), app language switch (Spanish and back), translations switch, widget how-to, no log in row (guest only), Your memory numbers | passed |
| `delete-account` | profile | Delete account: the question, Cancel keeps everything, Delete → the first intro card as a new guest, also after a restart | passed |
| `onboarding-resume` | onboarding | The app closed during "Making your plan" opens there again and goes on to the plan box (#119) | passed |
| `onboarding-resume-plan-box` | onboarding | The app closed at the plan box opens on the tabs; Start begins the first round with its tutorial | failed in the last pass (A6), passed with #128 |
| `lock-widgets` | widget | Widget card → how-to page; "I set it up" closes the card; the address a widget tap opens starts Review on the hard word as a look card (flip, Next) | passed |
| `guest-login` | platform | The same guest after a restart, on every tab and in the Kai chat | passed |
| `app-launch` | platform | A fresh install opens on the intro cards; a restart before the end opens them again | passed |

## What the flows found, and what was fixed
- **Server bug, fixed (#123):** an old V1 learner (own decks, no plan) who taps "Make my plan" could get "Could not make your plan. Try again." Reading the plan gives the own deck its place while the plan's texts job saves the deck names; the two wrote the same rows in a different order and Postgres stopped one ("deadlock detected"). Both now take the learner's lock first. Found by `v1-learner` in the full pass; failing database test first (`plan.test.ts`), then the flow passed twice with the fix.
- **App bug, fixed (#122):** after the app language switch in Profile, the tab buttons showed Spanish but VoiceOver still said "Decks, Review, Profile" in English (the native tab keeps the first name it gets). Now each tab gets its name every time (`src/app/(tabs)/_layout.tsx`), with a failing Jest test first (`__tests__/tabs-v2.test.tsx`). Found by `profile`.
- **Dev build:** a yellow React Native warning banner ("Open debugger to view warnings", from an animation listener) sat over the intro's Next button and took taps. That one harmless warning is now hidden in dev builds (`src/app/_layout.tsx`, `LogBox.ignoreLogs`). Release builds never show the banner.
- **Stand-in Kai** (local runs only): it had no answer for its own opening options "Make my own deck", "Add a word" and "Ask a question" (it said "Tell me more"). Now each gets its own short answer, with a unit test (`test/unit/kai-decks.test.ts`). With the real model these always worked.
- **Two local-only server routes for the flows** (never in production, not in `openapi.json`, unit and database tests): `POST /dev/clock` moves the review clock forward by whole days (the next-day flow); `POST /dev/v1-learner` turns a learner into a V1 learner with no plan (the V1-learner flow).
- Flow fixes (not product bugs): quick-check options come in a random order (tap by text); from A2 up the app text is in the language being learned, so the Spanish-learner flows name buttons in both languages; the band shows the plan's real word count (1,150 for the stand-in plan); the widget how-to page shows a sample word, not the learner's list.

## Decided (nobody was asked tonight)
- The first round's wrong quick check does not make its word a Hard word: contract 5 (B2) says an answer to the two first-round checks never changes a level. The flows follow the contract.
- "Too easy" does not use up one of today's new words (contract 5). After a round of 5 with one Too easy, Review home says "1 new word". The flows follow it (this is open decision D in `join-findings.md`).
- The stand-in Kai behind the Kai button speaks Spanish for every learner (it was written for Spanish learners). Kept: the flows read its Spanish lines; the real model speaks the learned language.
- A V1 learner is made for the flow by `POST /dev/v1-learner` on a V2 learner (plan removed, the started deck kept as a V1 deck, the other plan decks removed). Join tested the real V1 database path once (`join-findings.md` 1); the flow tests the screens.

## Open (not fixed tonight)
- **A6, fixed after the last pass (#128):** after the app was closed at the plan box, Review's Start opened a round with no tutorial. Found by `onboarding-resume-plan-box`, sent to Code review, fixed in #128; the flow passed on it. Still worth a look: that first round said "10 words left", not 12 as the onboarding round does with its two quick checks.
- **Intro "Next" sometimes does not take a synthetic tap** (simulator, about 1 tap in 3 in some runs; the screen keeps moving with Kai). A tap by hand also missed once. The flow taps again when the next card did not come (`e2e/subflows/intro-next.yaml`). Not found in code; worth a look on a real iPhone.
- Round counter: "12 words left" in the first round (it counts the 2 quick checks; the picture says 10). Known, `join-findings.md` D7.
- The Profile goal box has no "Change" button (`docs/product.md` 7.2 says "with Change"). For the design check.
- Profile "Your goal" shows the stand-in's answer "A job interview" (the date answer), not a sentence. Known, `join-findings.md` E5.

## How the passes went
| Pass | Code | Green | What failed |
|---|---|---|---|
| 1 | `v2` up to #105 | 5 of 18 | Quick-check options in random order (the flow tapped by place); Spanish app text from A2 up |
| 2 | `v2` up to #119 | 11 of 21 | The plan's real word count (1,150), translation lines, the tab names bug, contract rules the flows had wrong |
| 3 | same | 7 of 10 | Flow text (plan box labels, the stand-in Spanish plan, the Skip button's name) |
| 4 | same | 3 of 3 | — |
| Full, #122 code | same + #122 | 20 of 21 | `v1-learner`: the server deadlock (#123) |
| Full | `v2` at `83a6389` | 21 of 21 | `app-launch` passed on a warm re-run (cold Metro the first time) |
| **Last** | **`v2` at `941a9da` + 3 new flows** | **23 of 24** | `onboarding-resume-plan-box`: the A6 bug |
| After #128 | `v2` at `38addc0` | 7 of 7 run again | `onboarding-resume-plan-box`, `first-run`, `onboarding-resume`, the Review flows: all green |

## Quarantined
None. (`onboarding-resume-plan-box` was parked for the A6 bug for about an hour and came out with #128.)

## Checks on the final `v2`
On `v2` at `941a9da` with this branch, 2026-12-02 evening, each run under the shared heavy-run lock:
- Jest (app): 96 suites, **760 passed**.
- Server unit tests: 59 files, **456 passed**.
- Server database tests: 35 files, **164 passed**.
- Typecheck: app and server clean. Lint: `npm run lint` (app) no errors, server `eslint src test` clean.
- `openspec validate --all --strict`: 31 passed, 0 failed.
- `npm run audit`: no high or critical advisories (picomatch skipped by rule).
- Load only: earlier tonight, with a Maestro pass running at the same time, two database tests failed once on timing (the deadlock test hit Vitest's 5-second limit; "a plan made before this rule gets its translations" gave its background job 2 seconds) and passed on the next run and alone. By the lead's rule they are noted here, not changed.

## Tests replaced (V1 flows removed; the README's V2 rule)
- `kai-character`, `welcome-kai-animations`: O0 Hello and O2 Welcome are gone; V2 opens on 4 intro cards (product.md 7.1 step 1) → `app-launch`, `first-run` (subflows `intro-cards`).
- `kai-chat-live`, `onboarding-kai-language`: the V1 onboarding chat script and the chat-language question are gone; V2 Kai asks 2 to 4 questions, translation switch on for A0/A1 (7.1 step 7, 7.6) → `first-run`, `onboarding-exam`, `onboarding-brand-new`.
- `onboarding-goal-interests`: no interests page; the goal has "Pass an exam" → "Which exam?" (7.1 step 5) → `onboarding-exam`.
- `onboarding`: duplicate of `guest-login` with the V1 path; the V2 onboarding is `first-run`.
- `new-words-decks`, `new-words-kai-chat`, `new-words-polish`, `new-words-single-words` (+ Android twin), `chat-translate-keyboard` (+ twin), `deck-pictures` (+ twin): the New words tab and deck ideas as the way in are gone; Kai's chat opens from the Kai button: own deck, add a word, a question, the translation switch, plan changes (7.2 Decks, Kai button) → `kai-chat`, `kai-plan-change`.
- `progress-home`, `progress-decks` (+ twin): the Progress tab is gone; Decks tab and deck pages, Profile with "Your memory" (7.2) → `decks`, `profile`.
- `remove-words-and-decks`: words are removed on the deck page (swipe left), decks in Edit (swipe left) → `decks`.
- `review-round-screens`, `review-rules`, `word-card` (+ twin): Easy / Hard / I know it and "a whole deck at once" are gone; Got it / Hard / Too easy with a spare word, new words per day, Learn 5 more, Undo under the bar, quick checks, Make a sentence (7.2 Review, 7.5) → `first-run`, `review-round`, `review-next-day`, `decks-next-deck`.

## Not tested
- A real iPhone (only the simulator).
- Real AI answers: the flows use the stand-in. The plan, Kai's questions, the plan change, quick checks and word sounds were not made by a real model. (Join walked them once with the real models: `docs/v2/join-findings.md`.)
- The word sound files: the stand-in server makes no sound (no OpenAI key), so the app used the phone's own voice. The sound button was tapped, not listened to.
- Android and the web (V2 is iOS only for now; the Android twin `home-widget.android.yaml` was not run).
- The real lock screen and home screen widgets (iOS does not let a test add a widget). The app side is tested: the widget card, the how-to page, and the address a widget tap opens.
- Log in buttons and Delete account (not built yet).
- Right-to-left mirroring for Persian (tech debt by design). Right-aligned Persian text was checked on a screenshot, not by a step.
- Voice typing in the chats (needs a microphone).
