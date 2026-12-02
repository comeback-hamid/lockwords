# Tasks

## 1. Server
- [ ] 1.1 Tests first: the runner finds fewer than 10 cases and refuses; a failed rule is named; a lower pass rate exits with an error; fixture mode makes no network call. Run them and see them fail.
- [ ] 1.2 Add the runner `scripts/evals.ts`, the rules file and the `evals` script. Verify: the runner tests pass and `npm run evals -- --fixture` is green.
- [ ] 1.3 Write 10 cases for `make_deck` (include Persian and Spanish learners and a 30-word deck). Verify: fixture mode passes them.
- [ ] 1.4 Write 10 cases for `use_it_feedback` (good, wrong, empty, other-language sentences). Verify: fixture mode passes them.
- [ ] 1.5 Write 10 cases for `kai_reply` (on script, off script, rude, empty). Verify: fixture mode passes them.
- [ ] 1.6 Add the fixture run to CI. Verify: CI is green with no key.
- [ ] 1.7 Real run: save the first baseline and the result file. Verify: `npm run evals` passes at the baseline; the cost is written in the result. Fix a prompt only if Hamid agrees.
- [ ] 1.8 Document the command in `apps/server/src/llm/README.md` and update `docs/roadmap.md` (the "Dev guide status" table). Verify: `openspec validate --all --strict`.

## 2. Rollout
- Not done: evals for the other 8 AI tasks (word pack, ask word, plan decks, translate script, check language, transcribe, deck pictures, Kai chat). One task per later change.
- Not done: a judge model. Later, when the rules cannot see a problem.
