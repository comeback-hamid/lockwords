# Tasks: kai-note-talk (step 1, part B)

Two PRs into `v2`. **B1 is server only and ships first.** B2 is the app. Start B1 after PR A1 of `kai-daily-note` is merged.

## 1. Server (PR B1)

- [ ] 1.1 Tests first: unit tests for `options.ts` (the order under a note by level, the fill by context, at most 3, a thanks or OK option dropped, the exceptions) and for `stop.ts` (close on turn 3, on turn 4 after a sentence that needs a fix, the count starts again after "Keep going", talks from a card are not counted). Run them, see them fail because the files do not exist.
- [ ] 1.2 Build `src/kai/options.ts` and `src/kai/stop.ts` (pure rules). Verify: the tests of 1.1 pass.
- [ ] 1.3 `Choice` gets an optional `kind`, saved in `kai_messages.choices` and sent in the API; migration (add-only) `kai_openers.turns`; the note's options are built by `options.ts`. Verify: integration test "a note's options, their order and kinds" for A1, B1 and C1; `npm run openapi` and the OpenAPI test pass.
- [ ] 1.4 `ending()` in `tab.ts` uses the new rules, behind the flag `KAI_TALK`. The prompt in `kai-chat.ts`: no forced question, options made for what was said, no thanks or OK option. Verify: integration tests for the scenarios of "Every Kai tab answer has 2 or 3 options" and "No option is a dead end"; the flag off gives today's answers.
- [ ] 1.5 Taps by kind in `turn()`: `example` (the note's checked sentence), `gap` (the card's example, 3 words, right or wrong, no review), `add` (the second word's card), `another_word`; an option with no kind is handled as today. Verify: integration tests for each kind, and "no model is called" for `example`, `gap` and `another_word`.
- [ ] 1.6 The stop: count the turns after the note, tell the model to close, replace a last line that still asks, give the one option `go_on`. Verify: integration tests for the 4 scenarios of "A good stop".
- [ ] 1.7 Sentence follow-ups in `judge()`: the new options after a fix and after a good sentence; the count rule untouched. Verify: integration tests for the 4 scenarios of "Next steps after a sentence"; the existing test of the count rule passes unchanged.
- [ ] 1.8 Counting and texts: `kai_events` gets `option_tapped`, `sentence_judged`, `chat_closed`; `scripts/kai-compare.ts` reads `sentence_judged`; about 10 new script lines (`tabTryAgain`, `tabBetterWay`, `tabAnotherWord`, `tabGoOn`, `tabClose1` to `tabClose3`, `noteAdd`, `noteQuiz`, `noteAbout`): `npm run kai:script:en`, then `npm run i18n:translate`. Verify: `kai-script-files.test.ts` and `npm run i18n:check` pass.
- [ ] 1.9 Eval with real models: `scripts/kai-eval` chats and edges run with the new rules (its `lib.ts` mirrors `tab.ts`). Verify: the report is in the PR; no answer without options, no thanks or OK option, under half of Kai's answers end with a question, every chat closes by turn 4, and the overall score is not under the last run's.
- [ ] 1.10 Docs and checks: `docs/product.md` 7.3a, `docs/v2/contract.md` 13b, 13e, 13f, `docs/events.md`, `docs/roadmap.md`, `apps/server/CLAUDE.md`. Merge `origin/v2`, then all server tests, typecheck and lint. Verify: all green; the PR lists "Tests changed:" (below) and a written result (requests and answers from the local server).

Tests that change because Hamid's rule changed (list them under "Tests changed:" in the PR; nothing else may be edited):
- `test/integration/kai-tab.test.ts`: "a tab turn always ends with something to answer" (now: always 2 or 3 options; a question is not enough); "a sentence Kai asks for is judged …" (only the buttons after it; the count rule stays); "after a sentence ask, a greeting or a 'later' is not judged: Kai answers and keeps asking" (the buttons); "a word card ends with 'Use it in a sentence' and 'Quiz me'" (the fill is by kind).
- `test/unit/kai-tab.test.ts`: "the tab rules are in the prompt only for a tab turn" (the prompt's rules change).
- `test/unit/kai-review-fixes.test.ts`: the tests that expect "Tell me more" and "Quiz me" as the fixed fill.

## 2. Mobile (PR B2)

- [ ] 2.1 Tests first: Jest tests for `kai_message_sent` (`how`, `option_kind`, `turn`), `kai_sentence_judged`, `kai_chat_closed`, `kai_chat_went_on`, an older server with no kinds, and a closing with one option. Run them, see them fail.
- [ ] 2.2 `npm run api:gen`; `src/api/client.ts`, `src/analytics/events.ts`, and the tap in `src/app/(tabs)/kai.tsx` pass the option's kind to the event. Verify: the tests of 2.1 pass.
- [ ] 2.3 Maestro flow `e2e/kai-note-talk.yaml` (area tag `kai`): the note, a tap on "Show me an example", a sentence with a mistake and "Try again", the closing with "Keep going". It records `e2e/videos/kai-note-talk.mp4`. Verify: the flow passes alone on the simulator.
- [ ] 2.4 Docs and checks: `docs/events.md`, `docs/roadmap.md`. Merge `origin/v2`, then all Jest tests, typecheck and lint. Verify: all green.

## 3. Rollout

- [ ] 3.1 After Hamid's first yes on the iPhone build: the full tests (all Jest and server tests, the `kai` Maestro flows on iOS and Android, `npm run e2e:web`, `/opsx:verify`, `/code-review`). Verify: the short report with `Skipped:` is in the PR.
- [ ] 3.2 One week after the server deploy: `scripts/kai-compare.ts` before and after (turns per chat, sentences written, own questions), and how many closings were followed by "Keep going". Verify: the numbers are in the chat with the lead.

## Workflow follow-up

- The lead deploys the server and ships TestFlight. This change never does.
- Archive (`/opsx:archive`) is the last commit of B2, after Hamid's second yes.
- Step 2 (teaching and offering) and step 3 get their own proposals.
