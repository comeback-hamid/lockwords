# V2 join: what was found when the pieces were put together

Kept by the Join stream. Last updated 2026-12-02. Three lists: **found**, **fixed**, **open**. Then the two answers the lead asked for: the database path and "old app, new server".

How it was tested: a fresh local database and a local server on this Mac with the real AI (Claude and OpenAI keys), the dev build on one simulator. Nothing in the cloud was touched.

## 1. The database path

**A fresh database:** all 19 migrations (0000 to 0018) apply cleanly. The server starts.

**A V1 database → V2:** I made a database with the migrations of `main` (0000 to 0015), ran the V1 server of `main` on it, and made a learner through the V1 routes: a profile (English, Spanish speaker, B1, work), two decks of 10 words, 12 swipes (6 Easy, 3 Hard, 3 "I know it"). Then I ran the V2 migrations (0016, 0017, 0018) on that database and started the `v2` server on it.

- The three migrations apply cleanly. They only add tables and columns. Nothing is dropped or renamed.
- **Nothing is lost.** Same 2 decks, 20 cards, 12 review events. Every word keeps its level, its "hard" mark, its next date and its "I know it" mark.
- The old profile gets `wordsPerDay = 10`. App language, exam and the chat answers are empty.

**What a V1 learner sees under V2:**

| Thing | What happens |
|---|---|
| Plan | They have **no plan** at first (`GET /v1/plan` → 404 `no_plan`). The Decks tab shows "Make my plan". One tap makes it (`POST /v1/plan`), from their old level and goal. The plan's sentence is general ("You can reach B2."), because they never had the new Kai chat. |
| Old decks | They stay. In the plan they are `own` decks and sit **right after the deck in use** (positions 1 and 2 in my test), with their green squares as they were. |
| Old progress | `learnedWords` counts the old Got it (Easy) and Hard words: 9 in my test. "I know it" words are "Too easy" words now: not counted, still restorable. Profile's "Your memory" shows the old words by level. |
| The round | The V2 rule "new words per day" now also covers the old decks' new words: 10 a day, then "Learn 5 more". Due words come back on their old dates. |
| Onboarding | Not shown again: the "finished" mark is on the phone and an app update keeps it. |

**One thing to know (not a bug):** once the plan is made, today's new words come from the plan's first deck, not from the old decks. The old decks' leftover new words wait until the plan reaches them (they are right after the deck in use).

## 2. Old app, new server

The TestFlight app on `main` calls 33 routes. I compared every one between `main` and `v2` (the request shape, the answer shape) and called the changed ones with the V1 app's own requests.

**Same shape, same behaviour (29):** `GET /v1/me`, `PUT /v1/profile/chat`, `PUT /v1/kai/chat/translation`, `GET /v1/word-test`, `POST /v1/word-test/next`, `POST /v1/word-test/estimate`, `POST /v1/languages/check`, `GET /v1/deck-ideas`, `POST /v1/decks`, `GET /v1/decks`, `POST /v1/decks/{id}/generate`, `GET /v1/decks/{id}` (two new fields, ignored by the old app), `DELETE /v1/decks/{id}`, `DELETE /v1/cards/{id}`, `GET /v1/hard-words`, `POST /v1/review/undo`, `GET /v1/review/summary` (still has `easy` and `known`), `GET /v1/review/rules` (still has `easyBackInDays`), `POST /v1/cards/{id}/use-it`, `/restore`, `/ask`, `POST /v1/transcribe`, `GET /v1/progress`, `GET /v1/widget/plan`, `GET /v1/kai/use-it-script`, `POST /v1/kai/reply`, `GET /v1/kai/chat`, `POST /v1/kai/chat/turns`, `POST /v1/kai/chat/messages/{id}/add-word`.

**Same shape, different behaviour (4):**

| Route | What the old app gets from the `v2` server |
|---|---|
| `GET /v1/review` | Still has `cards`. But **only 10 new words a day**. The old app has no "Learn 5 more" button, so a tester who makes a new deck after today's 10 gets an empty round until tomorrow. With V1 the whole deck came at once. |
| `GET /v1/review?deckId=` ("Review this deck") | The same limit: 0 new words when today's 10 are used. |
| `POST /v1/cards/{id}/swipe` | `easy` and `known` are still taken. A new word beyond today's number answers `409 not_due`; the old app never asks for one, because the round does not give it. |
| `PUT /v1/profile` | Works. The old app always sends `interests` (1 to 5); fine. |

**Changed, but the old app never called it:** `GET /v1/plan` (the three deck ideas) is now the V2 plan; the old one is `GET /v1/word-plan`.

**Will change when Onboarding (#97) merges:** `GET /v1/kai/script` loses the V1 keys (`explain1`…`explain6`, `goodChoice`, `ready`, `practice`, the deck ideas…). The old app falls back to its built-in English lines, so a tester who is not an English speaker gets Kai's onboarding lines in English, not in their language. Nothing crashes. See "Open" below.

**So: can V2 go to the live server while V1 testers use the old app?** Almost. Two things stand in the way, both small:
1. The 10-new-words-a-day limit for the old app (a real change for V1 testers).
2. Kai's V1 script keys (after #97).

And two things must **not** be removed from the `v2` server while the old app is in use, although the contract says "until stream D is merged": the `cards` list in `GET /v1/review`, and the V1 names `easy` / `known` (swipe directions, summary fields, `easyBackInDays`).

## 3. The server walk with the real AI (no screens)
A Spanish speaker, B1, goal work, "product designer at a bank", interview on 20 January.
- `POST /v1/plan` → `ready` in **71 seconds**. 44 decks. Sentence: "Ready for your interview on 20 January." The first deck was tailored: "Presenting your design work".
- First round: 10 cards + the 2 quick checks (pick the meaning after card 3, fill the gap after card 7). Every card had a picture and a sound file.
- Got it, Hard, Too easy (a spare word "iterate" came in), both check answers, Undo, "Learn 5 more", the summary, the memory numbers and the plan's squares all answered as the contract says.
- Decks 2 and 3 were ready about 3 minutes after the plan.

## 4. Found, fixed, open


### The two walks on the simulator (real AI, local server)
1. **Spanish speaker, B1 from the word test, goal work.** Intro cards → languages → level → word test (3 pages, "About level B1") → goal → 10 words a day → Kai chat (name, job, date, what first; Spanish under each line with the switch on; tap options in Spanish) → "Making your plan" with the server's steps → plan box (45 decks, "Ready for your interview on 20 January.") → plan pop-up (the real `PlanView`) → first round: the 5 tutorial steps, 10 words, "pick the meaning" after card 3, "fill the gap" after card 7, Got it / Hard / Too easy, a skip → Review home with the widget card → "All cards done" → Decks (edit: drag, swipe left, Delete with its question; deck page; card pop-up; Kai button) → "Learn 5 more words" → Profile (goal, words a day saved as 15, translations switch, "Your memory" with real numbers, log in page, widget how-to). **Passes.**
2. **Brand new (A0), Persian speaker, goal travel.** No word test. Kai's lines with Persian under them, right-aligned, switch on by itself; Persian tap options → plan from `en-a0-a1` in 49 seconds ("Ready for Istanbul in March 2027.", 43 decks) → first round with the tutorial, Persian meanings, a check with Persian options → Review home → widget how-to → Decks. **Passes after fix 1 below.**

Word sounds: the app downloaded the server's MP3 files (seen in the app's cache folder). I could not listen to them.
A Release build for a real iPhone compiles from this branch (no signing, no upload): `xcodebuild … -configuration Release -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO build`.

### Fixed in this PR
| # | Screen | What I saw | What it was | Fix |
|---|---|---|---|---|
| 1 | Onboarding chat, Persian speaker | Kai's first lines in English only, with the switch on. A brand-new learner cannot read them. | The model dropped the `**` marks of 2 lines; the server's check then refuses the whole script and gives English. It also took 5 to 10 seconds, and the chat waits 8. | Server: lines that lost marks are asked for once more, alone (`llm/claude.ts`). Two calls for one language at the same time share one translation (`routes/kai.ts`). App: Kai's lines are asked for as soon as both languages are picked (`onboarding/warm-script.ts`). |
| 2 | Quick check "pick the meaning" | The word twice: big, and small under it. | The server sends the word as `prompt` and as `word`; the card drew both. | `review/quick-check.tsx` shows the prompt only when it is not the word. |
| 3 | Card back, the example | Only "experience" was green for "user experience"; nothing was green for "hello" in "Hello, I am Sara." | A V1 rule cut the first part of every word as an article, and compared capital letters. | `review/example-mark.ts`: the whole phrase as the example writes it. |

### Open: needs a decision (for the lead and Hamid)
| # | What | Options |
|---|---|---|
| A | **V2 server with the old TestFlight app: 10 new words a day and no "Learn 5 more" button** (section 2). | (1) Keep V1 testers on the V1 server until they have the V2 app. (2) The server gives the old app the V1 round (no daily limit) when the request has no V2 mark; the V2 app sends a header. (3) Accept it. |
| B | **`GET /v1/kai/script` lost the V1 keys**: a V1 tester who does not speak English gets Kai's onboarding lines in English. | Put the V1 keys back next to the V2 ones (about 25 lines; every kept script is translated again once), or accept it with option A1. |
| C | **A brand-new learner's plan says "1,000 words" but holds about 550** (`en-a0-a1` has small decks; the contract says `goalWords` is always 1000). The band then reads "10 of 1,000 words" and can never be full. | **Fixed (`fix/v2-goal-words`):** `goalWords` is the plan's real size, to the nearest 50, and follows the plan. The band says "Your next 550 words". |
| D | After the first round with one "Too easy" swipe, Review home says "1 new word" and Start, not "All cards done" (Too easy does not use up a new word; by the contract). | Leave it, or end the day at the first round's end. |

### Open: inside one stream's area
| # | Stream | Screen | What I saw | The spec |
|---|---|---|---|---|
| 1 | F2 | Everything, A0 learner | Intro cards, question screens, the tutorial, Review, Decks and Profile are in English for the Persian speaker. | Own language for A0 and A1. Expected: F2 is not merged yet. |
| 2 | E | Intro cards 3 and 4 | Plain icons in a green box where the approved picture has drawings (the restaurant scene, the deck pictures). | `1-onboarding-intro-goal-words.png`. E's notes already say the illustrations are missing. |
| 3 | E | Kai chat, "What do you want to learn first?" | 4 tap options. | 2 or 3 options (`behavior.md`). |
| 4 | E | Kai chat, Persian name | "Hi !سارا 😊" is drawn in the wrong order: an English line with a Persian name is taken as a right-to-left line. Kai also greeted twice ("Nice to meet you" and "Hi"). | Small. |
| 5 | E | Profile, "Your goal" | "job interview in English" (no capital, not a sentence). The chat saves it as `targetNote`. | The picture has a full sentence. |
| 6 | H | Kai button chat | Still the V1 chat ("I have 3 decks ready for you"); its tap options are English with the switch on. | Expected: H is not merged yet. |
| 7 | D | Round counter | "12 words left" in the first round: it counts the 2 checks. The picture says 10. | Small. |
| 8 | C | Deck rows | A deck's title has no translation line for an A0 learner (the plan box shows one). | Not in the picture; say if it is wanted. |
| 9 | V1 | "What language do you speak?" | Still says 1/10 on the second language screen. | Small, was so in V1. |

### Not checked
- Maestro flows (they still walk V1 onboarding; they are for the full tests after Hamid's yes).
- Android and the web (V2 is iOS only for now).
- Log in buttons, Delete account, Languages row: not built yet (stream C's notes).
- A real iPhone. Which server the iPhone build talks to is one setting, in three parts that belong together: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, given when the build is made (`apps/mobile/src/config/backend.ts`). None = the live server. For a V2 server that uses the same login: set the first to the V2 server's address and the other two to the live values in `CLOUD` in that file.
