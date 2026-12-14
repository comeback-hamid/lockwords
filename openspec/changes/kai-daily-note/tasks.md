# Tasks: kai-daily-note (step 1, part A)

Two PRs into `v2`. **A1 is server only and ships first.** A2 is the app. Start A1 only after the `kai-translation` PR is merged (same files).

## 1. Server (PR A1)

- [x] 1.1 Tests first: write the unit tests for `pickNote` (bands, no kind twice, no word twice, the 3-day rule, the first days, Hard word → `memory_trick`, rare praise and pick-up, 1 ask in 4, streak and lessons first) and for the note's code checks (2 lines, words per line by level, the word in line 1, the taught word in the translation). Run them, see them fail because `src/kai/note.ts` does not exist.
- [x] 1.2 Build `src/kai/note.ts` (pure: `pickNote`, `noteBand`, the kinds, the code checks). Verify: the tests of 1.1 pass.
- [x] 1.3 Migration (add-only): `kai_openers.note_kind`, `asks`, `read_at`, `check`, `second_word`. Store queries in `tab-store.ts`: words that qualify (planted 3 days ago, no read note), all notes of a learner, mark read. Verify: integration tests for each query on `lockwords_test`; `account-delete.test.ts` still passes.
- [x] 1.4 `src/llm/kai-note.ts`: the writer prompt and shape, the checker prompt and shape, both fixtures. It replaces the kinds of `kai-opener.ts` that leave; `praise`, `streak`, `yesterday` keep their prompts. Verify: unit tests on the prompts (the 5 words, the kind's ask, the level rules, the taught-word rule) and on both answer shapes.
- [x] 1.5 The making chain (`src/kai/note-make.ts`): writer → code checks → checker → one rewrite → safe note; `origin` not sure → `usage`. Verify: unit tests with fixtures for pass, rewritten, `usage`, fallback and a thrown model; the verdict is saved in `check`.
- [x] 1.6 The job (`src/kai/note-jobs.ts`): queue `kai-note`, one per learner and day, an inline runner for tests. `POST /v1/kai/opener` starts it and waits 25 s at most; lessons, `new_word` and the safe note save at once. Flag `KAI_NOTE=false` keeps today's kinds. Verify: integration tests "one note for two requests at once", "a slow job gives the safe note", "the flag off gives today's opener".
- [x] 1.7 The dot and read: `GET /v1/kai/dot` answers `note` and starts the job; `tab_opened` marks the note read; a never-read message is replaced the next day, a read one stays. Verify: integration tests for the 4 dot scenarios and the 2 replace scenarios of the spec; `npm run openapi` and the OpenAPI test pass.
- [x] 1.8 Memory and counting: Kai is told its last 10 notes and any old note about a word in the learner's text (`memory.ts`, `db/kai-memory.ts`); `kai_events` gets `note_read` and `note_checked`; `scripts/kai-events.ts` prints them. Four new script lines (`noteExample`, `noteSentence`, `noteGap`, `noteFallback`): `npm run kai:script:en`, then `npm run i18n:translate`. Verify: unit tests on `memoryLines`; `kai-script-files.test.ts` passes; `npm run i18n:check` passes.
- [x] 1.9 Eval with real models: the `notes` mode in `scripts/kai-eval` and the trap set of 40 notes; `scripts/kai-compare.ts` (the five numbers from the database) and `scripts/kai-notes-report.ts`. Verify: the eval's report is in the PR and meets the bars of design D9d; the measured tokens and seconds of both calls are in the PR next to the estimate of D6; the baseline of the 14 days before is in the PR.
  - Decided while building (A1): three more add-only columns than 1.3 lists (`learned`, `replaced`, `note` for the checked example); three new script lines, not four ("Make a sentence with …" reuses `tabWordSentence`; `noteGap` is used from part B); the unit tests listed below did not need a change, because the old opener prompts stay for `KAI_NOTE=false`.
  - Not done: `scripts/kai-eval/lib.ts` still mirrors the old daily kinds (the talk eval of part B changes it); the note has its own eval, `scripts/kai-eval/notes.ts`.
  - Eval result (2026-12-14, real models, 52 notes A1–C1, Persian and Spanish speakers learning English): 35 passed, 10 written again, 7 safe notes (13%; bar 15%). Traps: 20 of 20 wrong notes stopped (bar 16), 18 of 20 good notes shown (bar 17). Measured: writer 2,300 tokens in / 1,180 out and 6.4 s a call, checker 1,330 in / 57 out and 1.3 s; about 0.53 cent and 10 s a note (estimate 0.6 cent), longest 20 s.
  - Not met: the outside judge (gpt-6.2-astra) marked 4 of 45 shown notes (bar: 2 of 80). All 4 are C1 notes on the word "leverage" and are about wording (a collocation called an idiom, a memory picture read as a definition); none is in A1–B2 (0 of 35). Hamid reads the Persian ones.
  - Not done: the baseline of the 14 days before, it needs the live database. The lead runs `scripts/kai-compare.ts` with the cloud console.
- [x] 1.10 Docs and checks: `docs/product.md` 7.3a, `docs/v2/contract.md` 13a, 13d, 13e, 13i, `docs/events.md`, `docs/roadmap.md`, `apps/server/CLAUDE.md`. Merge `origin/v2`, then all server tests, typecheck and lint. Verify: all green; the PR lists "Tests changed:" (below) and a written result (the request and the answer from the local server) in place of a video.

Tests that change because Hamid's rule changed (list them under "Tests changed:" in the PR; nothing else may be edited):
- `test/integration/kai-tab.test.ts`: "one opener a day … an unanswered one is replaced the next day" (now: never read); "praise … the model failing gives a quiz the server makes" (now: the safe note); "no profile: no opener, no dot" (the dot's new field); "the opener knows the learner … new kinds take turns" (the kinds no longer take turns); "a 'Which is right?' or gap opener with a wrong shape falls back" (those kinds are gone as daily messages).
- `test/integration/kai-b12.test.ts`: "the day's opener teaches … then the kinds go on" (after a lesson comes a note); "Kai's memory: what it asked before" (10 notes, not 5 openers).
- `test/unit/kai-tab.test.ts`: "the opener prompt gives the server numbers for praise and no buttons for a quiz" (no quiz prompt).
- `test/unit/kai-behaviour.test.ts`: "5, 10: the opener gets the facts about the learner and asks for new kinds"; "a real A0 opener with 3 lines is kept" (a note has 2 lines).
- `test/unit/kai-review-fixes.test.ts`: "15, 16: safer fun facts" (the fun fact is now `origin` with the check).
- `test/unit/kai-b12.test.ts`: "Kai's memory, as Kai reads it" (the notes line).
- `scripts/kai-eval/lib.ts` mirrors `tab.ts` and changes with it (not a test, but it must stay in step).

## 2. Mobile (PR A2)

- [x] 2.1 Tests first: Jest tests for the dot (a note waits → dot; tab opened → no dot; `making` → no dot and one more ask after 10 s; only a level message → dot; a failed request → no change) and for `kai_note_shown` (once a day) and `kai_dot_shown`. Run them, see them fail. Mind the React Compiler note in `__tests__/practice-clock-compiler.test.ts` for the dot's store.
- [x] 2.2 `src/kai-tab/dot.ts` (a small store fed by `api.fetchKaiDot()`) and `_layout.tsx`: the dot = the server's `note: "ready"` or the unread level message, never on the Kai tab. `npm run api:gen` for the new field. Verify: the tests of 2.1 pass.
- [x] 2.3 Events: `kai_note_shown`, `kai_dot_shown`, `note_kind` on `kai_opener_loaded` (`src/analytics/events.ts`, `src/api/client.ts`). Verify: the event tests pass; `docs/events.md` has the rows.
- [ ] 2.4 Maestro flow `e2e/kai-daily-note.yaml` (area tag `kai`): the dot is on, open the Kai tab, the note and its options show, the dot is gone. It records `e2e/videos/kai-daily-note.mp4`. Verify: the flow passes alone on the simulator.
  - Not done: the flow is written (`e2e/flows/kai-daily-note.yaml`) but was not run: this session may not boot a simulator. It checks the dot with day 1's message (the lesson). A word note needs a second day, and `POST /dev/clock` moves the review day only, not Kai's day; giving `kaiNow` the test clock in `src/index.ts` is a small follow-up for the full test pass.
  - The two listed Jest tests did not need a change: a server answer with no `note` field still gives no dot, and the new rule has its own file, `__tests__/kai-note-dot.test.tsx` (10 tests). Two Maestro lines changed with the rule: `kai-tab-chat.yaml` and its Android twin no longer assert "no dot" after onboarding.
- [x] 2.5 Tests that change because the rule changed: in `__tests__/kai-tab-chat.test.tsx` "today's opener alone gives no dot, even when the server says it waits" (now: a ready note gives the dot); in `__tests__/kai-tab.test.tsx` "no message: the Kai tab has no dot" and in `decks-tab.test.tsx` "no notice: no dot" (now also: and no note waits). The level-message dot tests stay as they are. List them under "Tests changed:". Verify: all Jest tests, typecheck and lint pass after merging `origin/v2`.
- [x] 2.6 Docs: `docs/product.md` 7.3a (the dot rule of 2026-12-08 is replaced by the new one), `docs/roadmap.md`, `apps/mobile/CLAUDE.md` if a new module needs a line. Verify: the docs pre-commit hook rebuilt `docs/*.html`.

## 3. Rollout

- [ ] 3.1 After Hamid's first yes on the iPhone build: the full tests (all Jest and server tests, the `kai` Maestro flows on iOS and Android, `npm run e2e:web`, `/opsx:verify`, `/code-review`). Verify: the short report with `Skipped:` is in the PR.
- [ ] 3.2 One week after the server deploy: run `scripts/kai-compare.ts` and `scripts/kai-notes-report.ts`, and give Hamid the five numbers before and after, the share of notes that fell back, and 20 notes to read. Verify: the numbers are in the chat with the lead.

## Workflow follow-up

- The lead deploys the server and ships TestFlight. This change never does.
- Archive (`/opsx:archive`) is the last commit of A2, after Hamid's second yes.
- Part B is the change `kai-note-talk`. It starts when A1 is merged.
