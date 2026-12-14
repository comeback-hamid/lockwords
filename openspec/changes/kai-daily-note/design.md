# Design: Kai chat step 1 (the daily note and the talk after it)

This design covers both changes of step 1: `kai-daily-note` (part A) and `kai-note-talk` (part B). Decisions D1 to D9 are part A. D10 to D13 are part B.

## Context

What exists today (read on `v2`, 2026-12-14):

- **The opener.** `POST /v1/kai/opener` (`tab-routes.ts`) calls `open()` in `tab.ts`. The first call of a review day makes the opener inside the web request: one call to `claude-haiku-5-5` (`llm/kai-opener.ts`, 12 s limit, thinking on). The kind is the next one of `OPENER_KINDS` after the last opener; a kind that cannot be made is skipped. When the model fails the server makes a quiz.
- **The word.** `store.words()` gives the learner's planted words, Hard first, then due today, then reviewed today. The opener takes the first one that the last opener did not use.
- **Saved as.** One row per day in `kai_openers` (kind, card, word, answer, message ids, `answered_at`), and its lines in `kai_messages`. An opener never answered is deleted from the chat the next day.
- **Made ahead already, by the app.** `preloadKai()` (`kai-tab/preload.ts`) calls the opener route when the tabs show and when the app comes to the front. So the opener is usually made at app start.
- **The dot.** `GET /v1/kai/dot` exists, but **no app build calls it**. The app shows the Kai dot only for an unread level message (`_layout.tsx`, Hamid 2026-12-08: "the opener gives no dot").
- **Turns.** `turn()` in `tab.ts` finds a tap by comparing the text with the options of Kai's newest line. `ending()` adds 2 fixed options when Kai's line does not end with a question and has fewer than 2 options.
- **Sentences.** A line with `sentenceCardId` makes the next typed text a try. `judge()` calls the Make a sentence judge. A good one on a word that could be swiped today counts like a Got it.
- **Memory.** `memory.ts` and `db/kai-memory.ts`: the last 5 openers, behaviour counts, what was taught. No table of its own.
- **Counting.** `kai_events` (server) and three PostHog events from the app: `kai_tab_opened`, `kai_opener_loaded`, `kai_message_sent`.
- **Langfuse is not wired** in the server (`llm/README.md`). The eval is `scripts/kai-eval` (real models, about $7 a run).

Constraints: old TestFlight builds talk to the live server, so the server part ships first and every route keeps its shape. Slow AI work is a pg-boss job (`apps/server/CLAUDE.md`). Migrations are add-only. Tests never call a real model.

The `kai-translation` session is fixing two translation bugs in the same files now. This design assumes its rule: the taught word, example sentences and options that are sentences to say stay in the learned language; with the switch off Kai speaks only the learned language.

## Goals / Non-Goals

**Goals**
- The server, not the prompt, decides: which kind, which words may be used, no repeats, the length, the dot, the stop.
- A note is shown only after a second model read it.
- Old app builds keep working with no change.
- Before and after can be compared with one definition.

**Non-Goals**
- Step 2 (teaching, offering, the day-1 note with Add) and step 3 (suggested questions, "+", Profile list, taste and mistake memory).
- A nightly job for all learners.
- Checking every chat answer a second time.
- Any SRS change.

## Decisions

### D1. A note is an opener row of kind `note`
Keep the table `kai_openers` and the route `POST /v1/kai/opener`. Add columns (add-only): `note_kind` (text), `asks` (boolean: the note asks for a sentence), `read_at`, `check` (jsonb: verdict, tries, model), `second_word` (text). `kind` gets the new value `note`.

Why: old apps read this route and show any Kai lines with `choices`. No app build branches on `kind` (it is only sent to PostHog). A new table would need a second read path and a new place in Delete account.
Not chosen: a new `kai_notes_given` table. More code, no gain in step 1. Step 3's Profile list can read `kai_openers` joined to its lines.

### D2. The server picks what today's message is (`pickNote`, a pure function)
In this order:
1. **A streak day** (7, 30, 100, 200, 365): `streak`, as today.
2. **A lesson is due** by today's rules in `teach.ts` (also day 1): `teach_word` or `teach_deck`, as today. Untouched in step 1.
3. **Praise**, rare: the learned-word count passed 10, 25, 50 or 100, or another 100, since the last message.
4. **Picking up the last talk**, rare: the learner typed in the chat on the review day before, and no pick-up in the last 7 days.
5. **A word note**: the normal case, below.
6. **No word qualifies** (a brand-new learner with nothing planted): the fixed `new_word` message, as today.

At most one of 3 and 4 in any 4 days.

### D3. The kind and the word of a word note
**Level band** (from `planCefr`, the plan level): low = A0, A1 · mid = A2, B1 · high = B2, C1, C2.

| Band | Kinds (`note_kind`) |
|---|---|
| low | `partner` (a word that goes with it), `opposite`, `phrase` (a tiny real phrase) |
| mid | `close_word`, `second_meaning`, `common_mistake`, `family` |
| high | `other_meaning`, `idiom`, `register`, `origin`, `culture` |
| all | `memory_trick` (only for a Hard word) |

**Kind:** the kind of the band that was used longest ago (never used comes first, in table order). So the kind is never yesterday's. If a Hard word qualifies and neither of the last 2 notes was a `memory_trick`, the kind is `memory_trick`.

**Words that qualify:** the learner's own card, planted (`isPlanted`), not Too easy, not removed, with a translation, planted 3 or more review days ago, and with no earlier note that was read. For a learner whose oldest word is younger than 3 days: the words planted first.

**Candidates:** the server sends up to 5 words to the model: Hard words first (only Hard words for `memory_trick`), then the store's order. When the note asks for a sentence (D4), words due today come first, so a good sentence can count.

**The model picks one of the 5** and says which (`pick`). Why: not every word has an opposite or an idiom, and the model can see which word fits the learner's goal and job. The server checks that `pick` is one of the 5. The model may answer `none`; then the server tries the next kind once.

**Goal:** the prompt gets the goal, job and interests (as the opener does today) and is told to tie the example to them when it is natural.

### D4. Kai asks for a sentence by itself, about 1 note in 4
`asks` is true when: the band is mid or high, it is a word note, the last note did not ask, and 3 or more notes passed since the last ask. Then the note's second line asks for one sentence about the learner's life with the word, and the line carries `sentence` (the `sentenceCardId` that exists). The next typed text is judged as today. This replaces the daily kinds `sentence` and `about_day`.

### D5. What the model writes, and what the code checks
Writer (`llm/kai-note.ts`, `claude-haiku-5-5`, thinking on as today) answers:
```
{ "pick": 0..4 | "none",
  "lines": [{ "text", "translation" }],          // 2 at most
  "example": { "text", "translation" },          // one sentence with the word, from their job or goal
  "second": { "word", "translation", "example", "exampleTranslation" } | null,  // the new word of partner / opposite / close_word / family
  "about": { "text", "translation" } | null }    // one short option about the learner
```
Code checks, before any second call:
- 2 lines at most. A0: one line in the learned language (6 words at most) and one in the learner's own, as `levelVoice` says today.
- Words per line: 10 at A1, 15 at A2 and B1; 220 characters at most from B2.
- The picked word is in the first line, in **bold**.
- No number that the server did not give.
- Every translation keeps the taught word (`withTaughtWords`).
- `example` has the word and is in the learned language.

A failed code check counts as a failed try (D7).

### D6. The fact check, and the cost
A second call reads the note before it is saved: the word, its meaning, the kind, the lines, `example`, `second`. It answers `{ "ok": boolean, "sure": boolean, "levelOk": boolean, "problem": string | null }`.

- **Model:** `claude-sonnet-5-5`, effort low. The review of 2026-12-07 found the fast model's word facts wrong too often; a second look by the same model is weak.
- `origin` passes only with `sure: true`. If not, the writer runs once more with the kind `usage` ("how people use it today").
- Any other kind that fails: one rewrite, with the checker's `problem` given to the writer.
- A second fail: the **safe note**, made by the server with no model: the fixed line `noteFallback` ("You know **{word}**. Here it is in a sentence:") and the card's own example sentence. Deck content was already checked when the card was made.
- `praise`, `streak` and the pick-up have no word facts. Their numbers are checked by code as today. No second call.
- The verdict is saved in `kai_openers.check` and counted (`note_checked`).

**Cost per learner per active day** (list prices: Haiku 5.5 $0.10 in / $0.50 out, Sonnet 5.5 $2 / $10, per million tokens):

| Call | Tokens in / out | Cost |
|---|---|---|
| Today's opener (Haiku) | about 900 / 900 | **$0.0005** |
| New writer (Haiku) | about 1,300 / 1,000 | $0.0006 |
| New checker (Sonnet, low) | about 600 / 400 | $0.0052 |
| **New total, no rewrite** | | **$0.006** |
| New total with 1 rewrite in 5 | | about $0.007 |

- What is measured: the opener's thinking is 400 to 600 tokens and its answer under 300; a call takes about 5 s, up to 7.6 s (21 real calls, `kai-opener.ts`). The input sizes are counted from the prompt text, not measured. Task A1.9 measures them with real calls before the PR is merged.
- A month of 30 active days: about **$0.18 to $0.21** a learner (today $0.016). A learner active 12 days: about $0.08.
- With a Haiku checker instead: about $0.001 a day. With a Fable checker: about $0.022 a day.
- No cost on a day the learner does not open the app (D8).

### D7. One note is made at most 3 model calls deep
Writer → code checks → checker → (one rewrite → code checks → checker) → safe note. So: 2 calls normally, 4 at most. The whole job has a limit of 40 s.

### D8. When the note is made: a job, started when the app starts
- A pg-boss queue `kai-note`, one job per learner and review day (pg-boss singleton key), with an inline runner for tests, like `decks/jobs.ts`.
- **Started by** `GET /v1/kai/dot` (new app builds call it at start, on every tab change and when the app comes to the front) and by `POST /v1/kai/opener` (old and new builds read it ahead at app start). Both need the learner's `X-Time-Zone`, which they already send.
- `GET /v1/kai/dot` never waits. It answers `note: "making"` and the app asks again after 10 s (once), and at its usual moments.
- `POST /v1/kai/opener` waits for the job, 25 s at most. If the note is still not there, it saves the safe note and answers. It never answers `502`, as today.
- Messages with no model call (lesson, `new_word`, the safe note) are saved at once, with no job.

Why not a nightly job for everyone: it pays for learners who do not come, it needs each learner's time zone and day, and the note would be about yesterday's words. Why not inside the web request, as today: two calls take 8 to 10 s, and up to 25 s with a rewrite.

### D9. The dot, and "read"
`GET /v1/kai/dot` answers `{ dot, opener, notice, note }`. `note` is `"making"`, `"ready"` (made and not read), `"read"`, or `null` (no profile). `dot` = `note` is `"ready"`, or `notice`. `opener` and `notice` stay as they are for any reader.

- **Read** = the Kai tab was opened while today's note existed. Every app build already sends `POST /v1/kai/events { name: "tab_opened" }` when the tab opens; the server sets `read_at` then. When the tab was opened in the 60 s before the note was saved (the learner is looking at the tab while it is made), the note is saved as read.
- The app: the Kai tab shows the dot when the server says `note: "ready"` or its own unread level message says so, and never while the Kai tab is on screen.
- **A note never read** is replaced the next day (its lines leave the chat, as an unanswered opener's do today), and its word may get a note later. **A read note stays**, also with no tap.
- `answered_at` is kept and still set by the first tap or text: it is one of the numbers we compare.

Old builds do not call the dot route, so nothing changes for them.

### D9b. Kai remembers every note
Nothing new is stored: every `kai_openers` row stays, and a read note's lines stay in `kai_messages`.
- Every turn, Kai is told its **last 10 notes** (day, kind, word, read or not), in place of "the last 5 openers".
- When the learner's text names a word that once had a note, Kai is also told **that note's lines**, however old.
- The writer of a new note is told the last 30 notes (word and kind) so it does not repeat a fact. The no-repeat rules themselves are the server's (D3).

### D9c. Events, and comparing before with after
The five numbers Hamid named, each with **one definition that reads the database**, so old days, old builds and new builds are counted the same way. A new script `scripts/kai-compare.ts --from --to` prints them per day:

| Number | Definition (database) |
|---|---|
| Learners who open the Kai tab on a day | distinct learners with `kai_events.name = 'tab_opened'` |
| Learners who tap or answer the note | `kai_openers.answered_at` on that day |
| Turns per chat | learner lines in `kai_messages` on a review day after that day's opener, per learner with at least one |
| Sentences written | `review_events.kind = 'use_it'` plus judged tries in the Kai tab (a `kai_events` row `sentence_judged`, new in part B; before it, only the counted ones exist) |
| Own questions | a learner line that is not one of the options of the Kai line before it, and is not a sentence try |

The first run gives the baseline for the 14 days before the deploy.

PostHog (for funnels with other app events): `kai_tab_opened` and `kai_message_sent` keep their names and meaning, so their old charts stay valid. `kai_opener_loaded` keeps its name and gets `note_kind`. New: `kai_note_shown`, `kai_dot_shown`. Part B adds `how` and `option_kind` to `kai_message_sent` and the new `kai_sentence_judged`.

### D9d. How we test that notes are true, short and level-fit
- **Unit tests, no model:** `pickNote` (bands, no kind twice, no word twice, the 3-day rule, the first days, rare kinds, 1 ask in 4), the code checks of D5, the retry chain of D7 with fixtures (pass, not sure → `usage`, fail twice → safe note).
- **Eval, real models** (`scripts/kai-eval`, new mode `notes`, about $3): the 7 learners × every kind of their band × 3 words, about 80 notes. Two judges from other companies score each note: true (yes or no), short, level-fit and useful (1 to 5).
- **A trap set for the checker:** 20 notes with a known wrong fact (a false word history, a wrong opposite, an idiom that does not exist) and 20 known good ones. Bars to merge A1: the checker catches 16 of 20 wrong ones and passes 17 of 20 good ones; after the check at most 2 of 80 notes have a wrong fact; level-fit 4.0 or more; the length rule 100% (it is code).
- **After the deploy:** `scripts/kai-notes-report.ts` prints from `kai_openers.check` how many notes passed, were rewritten or fell back, per kind and level, and 20 notes of the week to read. Hamid reads the Persian ones.
- Langfuse: not in this change (not wired in the server).

### D10. (Part B) Options are typed, and built by the server
Each option gets a hidden `kind`, saved with the line (`kai_messages.choices`) and sent as an optional field of `KaiChoice`. The app still sends only the tapped text; the server finds the kind from the newest Kai line. So old builds work.

A word note has 2 or 3 options, in this order:
1. **The easiest, one tap:** `example` ("Show me an example"). The sentence is the note's `example`, already written and checked, so the tap needs no model call.
2. **Try it:** `sentence` ("Make a sentence with {word}") from A2; `gap` ("Fill the gap") at A0 and A1. Left out when the note itself already asks for a sentence.
3. **One more:** the model's `about` option (about the learner), or `add` ("+ Add {second word}") when the note taught a word the learner does not have, or `quiz` ("Quiz me on {word}"). `add` wins when there is a new word; else `about` and `quiz` take turns by day.

Option kinds and who answers the tap:

| Kind | Answered by |
|---|---|
| `example` | the server, from the note's `example`; then new options |
| `gap` | the server: the card's example with `___` and 3 word buttons (the `fill_gap` code that exists) |
| `quiz`, `quiz_again`, `practice` | the server (the chat quiz that exists) |
| `add` | the server: the word card of `second` with "+ Add to my words" (the add route that exists) |
| `sentence`, `try_again` | the server sets the sentence ask on the next Kai line; the typed sentence goes to the judge |
| `another_word` | the server: the next word that qualifies, with a sentence ask (fixed line, no facts) |
| `go_on` | resets the stop counter; the model continues |
| `more`, `about`, `better_way`, typed text | the model (`kaiTurn`) |

Options that name the word keep it in the learned language. Options that are sentences or words to say (the gap's 3 words) have no translation.

### D11. (Part B) Never a dead end, kept by the server
`ending()` changes: a Kai tab answer always has **2 or 3 options**. "The line ends with a question" is no longer enough. Kai's line need not end with a question.
- Fewer than 2 from the model: the server fills from the context: after an example `sentence` (or `gap`) and `more`; after a word card `sentence` and `quiz`; after a failed sentence `try_again`, `example`, `another_word`; after a good sentence `better_way`, `another_word`; else `more` and `quiz`.
- More than 3: cut to 3.
- An option whose text is only a thanks or an OK is dropped before the count. The list (`DEAD_ENDS`) has those words in English and in the script languages; the prompt forbids them too; the eval counts any that slip through.
- Exceptions, as today: the app leaves the chat (Practice, a plan change), and the app's own questions ("Which word?", "What should your deck be about?"), which are typed answers. And the closing line (D12).

### D12. (Part B) A good stop, kept by the server
The server counts the learner's turns after today's note (`kai_openers.turns`, a new column). On turn 3 (turn 4 when turn 3 was a sentence that still needs a fix) the answer is a **closing**:
- The model is told to answer and then close warmly in one line with no question. If its last line still ends with a question, the server replaces that line with a fixed closing line (`tabClose1` to `tabClose3`, picked by the day).
- The options are exactly **one**: `go_on` ("Keep going"). This is the one place with a single option.
- A typed question of the learner's own always gets its answer; the closing is added to it, never in place of it.
- `go_on` sets the count to 0. A later talk that day closes again after 4 turns.
- Only the talk after the daily note is counted. A talk from a card's Kai button, a level message, "Add a word" or "Make a deck" is not.

### D13. (Part B) Make a sentence, and kind corrections
The judge and its lines stay (`useItJudge`, praise first, one short fix in bold). What changes is around it:
- After a sentence that needs a fix: `try_again` · `better_way` ("Show me a better way to say it") · `another_word`. Today: "Show me an example" · "Skip this word".
- After a good one: `better_way` · `another_word` (and the judge's follow-up question when it gave one).
- A sentence in the learner's own language is never accepted as the made sentence (the `kai-translation` rule; `isSentenceTry` already refuses another script).
- The count rule is unchanged: once a word a day, only a word that could be swiped today.
- Every judged try is counted (`sentence_judged`: good, counted), so "sentences written" can be compared.
- A0 and A1 get `gap`. It does not count as a review, like the chat quiz.
- Not here: remembering typical mistakes (step 3).

## Risks / Trade-offs

- **The dot is on most mornings again** → Hamid's question 1. It goes off on the first open, and `kai_dot_shown` against `kai_tab_opened` shows if people still ignore it.
- **The checker rejects good notes** → the trap set's bar (17 of 20 good ones pass); the weekly report shows the fallback rate; above 15% we look at the prompt.
- **The checker is wrong too** → it only removes notes; it never writes one. Word histories need `sure`.
- **Later answers in the talk are not checked** → question 10. The first tap (`example`) is already checked.
- **The words run out** (a learner with 30 words gets 30 notes, then none) → "never the same word twice" is kept. The learner then gets the fixed `new_word` message until new words are 3 days old. A learner who practices gets new words faster than one note a day uses them.
- **The job is late on a cold start** → the opener route waits up to 25 s and then gives the safe note; the dot route says `making`.
- **Two sessions edit `tab.ts` at once** (`kai-translation`) → A1 starts after that PR is merged, and merges `origin/v2` first.
- **10 times the opener's cost** → still under 1 cent a day; question 2 offers the cheap checker.

## Migration Plan

1. **A1 (server)** ships alone. Old builds get notes through the route they already call. Flag `KAI_NOTE=false` puts back today's kinds without a deploy.
2. Run `scripts/kai-compare.ts` for the 14 days before, keep the numbers in the PR.
3. **A2 (app)**: the dot, the new events. Needs no native change.
4. **B1 (server)**, then **B2 (app)**. Flag `KAI_TALK=false` puts back today's `ending()`.
5. Roll back: the two flags. The new columns stay (add-only).

## Open Questions

None that can wait. Everything that changes what is built is in `proposal.md`, "Open questions for Hamid".
