# Proposal: Kai chat step 1, part A: the daily note

Planning only. No code before Hamid's yes.

Epic: **Kai chat (2026-12-14), step 1** (batch 3 of the next update). It is not in `docs/roadmap.md` yet; the first build PR adds the row.

Source: `~/research/lockscreen-words/kai-chat-proposal-2026-12-14.md` (parts 1, 2, 2b, 3, 4, 8 and "FINAL DECISIONS").

**Step 1 is too big for one change (more than 10 tasks), so it is split in two:**

| Change | What | PRs |
|---|---|---|
| **`kai-daily-note`** (this one) | The note itself: which word, which kind, 2 short lines, the fact check, made ahead, the red dot, Kai remembers every note | A1 server, A2 app |
| **`kai-note-talk`** (next folder) | The talk after the note: options that always lead somewhere, a good stop, make a sentence with kind corrections | B1 server, B2 app |

One design covers both: `design.md` in this folder. A ships first and works alone.

## Why

Kai's daily message is a quiz machine on a timer. 4 of the 10 daily kinds are a quiz or homework. The kind is a fixed turn (`OPENER_KINDS` in `apps/server/src/kai/tab.ts`), not picked for the learner. Word facts are not checked. Kai only remembers its last 5 daily messages (`MAX_ASKED`).

Hamid decided (2026-12-14): once a day Kai gives **one small new thing about a word the learner already learned**, true and short, and the red dot shows only when that note waits.

## What Changes

**New**
- **The daily note.** One note a day: 2 short lines about one of the learner's own words, with one new thing in it. The server picks the kind by level:
  - A0–A1: a word that goes with it · the opposite · a tiny real phrase.
  - A2–B1: a close word and the difference · a second meaning · a common mistake · the word family.
  - B2 and up: another meaning · an idiom · formal or casual · where it comes from · a culture point.
  - A Hard word gets a memory trick, at every level.
- **Which word.** A word planted 3 or more days ago, never a word that already had a note. The server gives the model 5 such words; the model takes the one that fits the kind and the learner's goal best.
- **No repeats.** Never the same kind two days in a row. Never the same word twice.
- **The fact check.** A second model call reads every note before it is saved. A word history ("where it comes from") is kept only when the check is sure; if not, the note becomes "how people use it today". A note that fails twice is replaced by a safe note the server makes with no model (the word in its own card sentence).
- **Made ahead.** The note is made by a background job when the app starts, not when the tab opens. So it is there at once.
- **The red dot.** On only when today's note is ready and not read, or Kai has a level message. Off when the Kai tab is opened.
- **Kai remembers every note.** Every note is kept for good. Kai is told its last 10 notes, and every old note about a word the learner names.

**Changed**
- The daily kinds `quiz`, `which_right` and `fill_gap` leave Kai's own daily message. "Quiz me" stays as an option (the chat quiz is unchanged).
- `fun_fact` and `culture` become note kinds (`origin` only for B2 and up and only when sure; `culture` for B2 and up).
- `sentence` and `about_day` become "Kai asks by itself": about 1 note in 4, never two days in a row, the note's second line asks for a sentence about the learner's life. From A2 up.
- `praise`, `streak` and `yesterday` (picking up the last talk) stay, but are rare (see design D2).
- When the model fails, the fallback is a safe note, no longer a quiz.
- A note that was never **read** is replaced the next day. Today the rule is "never **answered**". A read note stays in the chat, also with no tap.
- `GET /v1/kai/dot` gets a new field `note`. `dot` now means: a note is ready and not read, or a level message waits.

**Stays as it is**
- The day-1 lesson (`teach_word`) and the teaching rules (`teach.ts`): untouched in step 1. Step 2 changes them. They do not clash: a lesson takes the day's place as today, and counts as that day's note for the dot.
- `new_word` ("Did you hear a new word today?") stays only as the message for a learner with no word to make a note about.
- "A sentence Kai asked for counts as a review": same rule, same code path.
- Level notices (too easy, too hard, first round): untouched. They still give the dot.
- Old app versions: every route keeps its shape. Only new optional fields are added.

## Not in this change (so nobody builds it now)

- **Part B of step 1** (`kai-note-talk`): typed options, never a dead end by the server, the good stop, the new sentence follow-ups.
- **Step 2:** teaching and offering (add a word, make a deck, the day-1 note with the Add button).
- **Step 3:** suggested questions, the "+" button for the three tools, the Profile list "Things Kai taught me", taste memory (what you tap goes first), mistake memory ("forgets the past tense").
- Langfuse tracing. It is not wired in the server today (`apps/server/src/llm/README.md`: "Not built yet"). The check results are kept in the database instead.
- Any SRS rule change.

## Analytics events

- PostHog, changed: `kai_opener_loaded` gets `note_kind` and `checked`. Its `kind` is `note` for a note.
- PostHog, new: `kai_note_shown` (`note_kind`, `level_band`, `had_dot`), `kai_dot_shown` (`why`: `note` or `notice`).
- Server table `kai_events`, new names: `note_read`, `note_checked` (`verdict`, `tries`).
- No learner text and no Kai line is ever sent (rule of `docs/events.md`).
- Before and after are compared from the database, with one definition for all app versions (design D9).

## Figma

No new frame. The note uses the Kai tab bubbles and options that exist (Figma V2 "Kai tab" KT1 to KT4, `docs/screens.md`). The dot is the icon that exists (`kai-dot.png`).

## Easy mode and other languages

Nothing for Easy mode. Other languages: the note is written in the learned language at the learner's level, with a translation, as today. The taught word, example sentences and options that are sentences to say stay in the learned language (the rule of the `kai-translation` session; `taught-word.ts`). With the translation switch off Kai speaks only the learned language.

## Capabilities

### New Capabilities
- None.

### Modified Capabilities
- `kai/server`: the daily note (pick, write, check, made ahead), the dot, Kai's memory of notes, the counting.
- `kai/mobile`: the Kai tab's dot follows the server; the note's events.

## Impact

- Server: `src/kai/tab.ts`, `tab-store.ts`, `tab-routes.ts`, `memory.ts`, `src/db/kai-memory.ts`, `src/db/schema.ts` (add-only columns on `kai_openers`), new `src/kai/note.ts` (pure rules), `src/kai/note-jobs.ts` (pg-boss job), `src/llm/kai-note.ts` (writer and checker, replaces `kai-opener.ts`), `src/kai/script.ts` (4 new fixed lines), `scripts/kai-eval/` (a `notes` mode), `openapi.json`.
- App: `src/app/(tabs)/_layout.tsx` (the dot), `src/kai-tab/preload.ts`, `src/api/client.ts`, `src/analytics/events.ts`.
- Docs: `docs/product.md` 7.3a, `docs/v2/contract.md` 13a, 13d, 13e, 13i, `docs/events.md`, `docs/roadmap.md`.
- Cost: about **0.6 cent per learner per active day** (today about 0.05 cent). See design D6.
- Texts: 4 new Kai script lines, translated by the reviewed pipeline. No new app text.

## Open questions for Hamid

Each one has my recommended answer. Say "yes to all" or name the numbers you want changed.

1. **The dot comes back for the daily note.** On 2026-12-08 you said: the daily message gives no dot, because the dot was always on. The new rule gives a dot when a note waits. It will be on most mornings until you open the Kai tab. Is that what you want? **I recommend yes.** It goes off as soon as the tab opens, and we count how often people open it.
2. **Which model checks the facts?** Sonnet 5.5 costs about 0.6 cent per learner per day. Haiku 5.5 costs about 0.1 cent but it is the same weak model that writes the note. **I recommend Sonnet.**
3. **Day 1 stays the "add your own words" lesson in step 1.** The day-1 note with the Add button comes in step 2. **I recommend yes.**
4. **A note you never read is replaced the next day. A note you read stays in the chat, also when you tapped nothing.** **I recommend yes.**
5. **A good sentence counts as a review only when the word is due today** (today's rule). Most note words are not due that day, so most sentences will not count. **I recommend we keep the rule in step 1.** Changing it is an SRS change of its own.
6. **Praise and "picking up our last talk" become rare.** Praise at 10, 25, 50 and 100 learned words, then every 100. Picking up the last talk at most once a week, only after you wrote something the day before. **I recommend yes.**
7. **C2 learners get the B2–C1 kinds.** **I recommend yes.**
8. **The first 3 days no word is 3 days old.** **I recommend:** use the words planted first, so a new learner still gets a note.
9. **A0 and A1: the "try it" option is "Fill the gap" only.** "Change one word" comes later. **I recommend yes.**
10. **Only the note and its example sentence are fact-checked.** Kai's later answers in the talk are not checked a second time (it would double the cost of every turn). **I recommend we accept this in step 1** and measure wrong facts with the eval.
11. **Four new Kai lines need the Persian pipeline** (and about 10 more in part B). OpenAI has credit again. **I recommend we run it.**
12. **Order:** part A (the note) ships first, then part B (the talk). **I recommend yes.**
