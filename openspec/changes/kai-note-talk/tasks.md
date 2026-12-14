# Tasks: kai-note-talk (step 1, part B)

Two PRs into `v2`. **B1 is server only and ships first.** B2 is the app. Start B1 after PR A1 of `kai-daily-note` is merged.

## 1. Server (PR B1)

- [x] 1.1 Tests first: unit tests for `options.ts` (the order under a note by level, the fill by context, at most 3, a thanks or OK option dropped, the exceptions) and for `stop.ts` (close on turn 3, on turn 4 after a sentence that needs a fix, the count starts again after "Keep going", talks from a card are not counted). Run them, see them fail because the files do not exist.
- [x] 1.2 Build `src/kai/options.ts` and `src/kai/stop.ts` (pure rules). Verify: the tests of 1.1 pass.
- [x] 1.3 `Choice` gets an optional `kind`, saved in `kai_messages.choices` and sent in the API; migration (add-only) `kai_openers.turns`; the note's options are built by `options.ts`. Verify: integration test "a note's options, their order and kinds" for A1, B1 and C1; `npm run openapi` and the OpenAPI test pass.
- [x] 1.4 `ending()` in `tab.ts` uses the new rules, behind the flag `KAI_TALK`. The prompt in `kai-chat.ts`: no forced question, options made for what was said, no thanks or OK option. Verify: integration tests for the scenarios of "Every Kai tab answer has 2 or 3 options" and "No option is a dead end"; the flag off gives today's answers.
- [x] 1.5 Taps by kind in `turn()`: `example` (the note's checked sentence), `gap` (the card's example, 3 words, right or wrong, no review), `add` (the second word's card), `another_word`; an option with no kind is handled as today. Verify: integration tests for each kind, and "no model is called" for `example`, `gap` and `another_word`.
- [x] 1.6 The stop: count the turns after the note, tell the model to close, replace a last line that still asks, give the one option `go_on`. Verify: integration tests for the 4 scenarios of "A good stop".
- [x] 1.7 Sentence follow-ups in `judge()`: the new options after a fix and after a good sentence; the count rule untouched. Verify: integration tests for the 4 scenarios of "Next steps after a sentence"; the existing test of the count rule passes unchanged.
- [x] 1.8 Counting and texts: `kai_events` gets `option_tapped`, `sentence_judged`, `chat_closed`; `scripts/kai-compare.ts` reads `sentence_judged`; about 10 new script lines (`tabTryAgain`, `tabBetterWay`, `tabAnotherWord`, `tabGoOn`, `tabClose1` to `tabClose3`, `noteAdd`, `noteQuiz`, `noteAbout`): `npm run kai:script:en`, then `npm run i18n:translate`. Verify: `kai-script-files.test.ts` and `npm run i18n:check` pass.
- [x] 1.9 (in part, see "Not done" below) Eval with real models: `scripts/kai-eval` chats and edges run with the new rules (its `lib.ts` mirrors `tab.ts`). Verify: the report is in the PR; no answer without options, no thanks or OK option, under half of Kai's answers end with a question, every chat closes by turn 4, and the overall score is not under the last run's.
- [x] 1.10 Docs and checks: `docs/product.md` 7.3a, `docs/v2/contract.md` 13b, 13e, 13f, `docs/events.md`, `docs/roadmap.md`, `apps/server/CLAUDE.md`. Merge `origin/v2`, then all server tests, typecheck and lint. Verify: all green; the PR lists "Tests changed:" (below) and a written result (requests and answers from the local server).

Decided while building (B1):
- An option the model wrote has no `kind` (its tap goes to the model, as before), so old apps and old lines read the same shape.
- A list of words with "Add all" gets no options added: it is the app's own question.
- The count is kept simple: a turn from a card's Kai button, "Add a word", "Make a deck" or after a level message stops the count for the rest of that day (`turns` = null).
- A line the learner has to answer (a quiz, a gap, a sentence ask) is never a closing; the next answer is.
- After a closing the count starts again as after "Keep going", so a learner who types on is not closed on every turn.
- 11 lines, not 10: `tabSentenceAsk` and `tabGapAsk` are new (Kai's fixed ask lines); `noteAbout` was not needed (the "about me" option is the note writer's own text).
- After a gap the options are "Fill the gap" and "Another quiz".
- Not done: 1.9 in full. `scripts/kai-eval/lib.ts` (the old in-memory copy of `tab.ts`, with a learner model and a judge) was not brought up to the new rules, so "the overall score is not under the last run's" was not measured. A new, smaller script (`scripts/kai-eval/talk.ts`) ran 10 talks with the real chat model and the server's own rules: 40 answers, 0 with fewer than 2 options, 0 thanks or OK options, 40% end with a question (bar: under 50%), 10 of 10 closed on turn 3 with Kai's own closing line, 0 quizzes started by Kai.
- Not done: the unit tests listed below (`kai-tab.test.ts` unit, `kai-review-fixes.test.ts`) needed no change: they build the prompt without `talk`, which keeps the old rule text.

Tests that change because Hamid's rule changed (list them under "Tests changed:" in the PR; nothing else may be edited):
- `test/integration/kai-tab.test.ts`: "a tab turn always ends with something to answer" (now: always 2 or 3 options; a question is not enough); "a sentence Kai asks for is judged …" (only the buttons after it; the count rule stays); "after a sentence ask, a greeting or a 'later' is not judged: Kai answers and keeps asking" (the buttons); "a word card ends with 'Use it in a sentence' and 'Quiz me'" (the fill is by kind).
- `test/unit/kai-tab.test.ts`: "the tab rules are in the prompt only for a tab turn" (the prompt's rules change).
- `test/unit/kai-review-fixes.test.ts`: the tests that expect "Tell me more" and "Quiz me" as the fixed fill.

## 2. Mobile (PR B2)

- [x] 2.1 Tests first: Jest tests for `kai_message_sent` (`how`, `option_kind`, `turn`), `kai_sentence_judged`, `kai_chat_closed`, `kai_chat_went_on`, an older server with no kinds, and a closing with one option. Run them, see them fail.
- [x] 2.2 `npm run api:gen`; `src/api/client.ts`, `src/analytics/events.ts`, and the tap in `src/app/(tabs)/kai.tsx` pass the option's kind to the event. Verify: the tests of 2.1 pass.
- Decided while building (B2): the server now sends `turn` (optional) on a counted turn's answer, so the app can put it on its events. How a message was sent is said by the tab in a small module (`src/kai-tab/sent.ts`) and not as a new argument of the send calls, because many older tests pin those calls.
- Not done: 2.3, the Maestro flow. With the stand-in server a new learner's first Kai message is the day-1 lesson, not a word note, and the test clock (`/dev/clock`) does not move Kai's day; the closing only counts turns after a note. So a flow cannot reach the note, the example tap or the closing yet. It needs a dev route that makes today's note for a test learner (a later small server PR). The same holds for the video.
- [ ] 2.3 Maestro flow `e2e/kai-note-talk.yaml` (area tag `kai`): the note, a tap on "Show me an example", a sentence with a mistake and "Try again", the closing with "Keep going". It records `e2e/videos/kai-note-talk.mp4`. Verify: the flow passes alone on the simulator.
- [x] 2.4 Docs and checks: `docs/events.md`, `docs/roadmap.md`. Merge `origin/v2`, then all Jest tests, typecheck and lint. Verify: all green.

## 3. Rollout

- [ ] 3.1 After Hamid's first yes on the iPhone build: the full tests (all Jest and server tests, the `kai` Maestro flows on iOS and Android, `npm run e2e:web`, `/opsx:verify`, `/code-review`). Verify: the short report with `Skipped:` is in the PR.
- [ ] 3.2 One week after the server deploy: `scripts/kai-compare.ts` before and after (turns per chat, sentences written, own questions), and how many closings were followed by "Keep going". Verify: the numbers are in the chat with the lead.

## Workflow follow-up

- The lead deploys the server and ships TestFlight. This change never does.
- Archive (`/opsx:archive`) is the last commit of B2, after Hamid's second yes.
- Step 2 (teaching and offering) and step 3 get their own proposals.
