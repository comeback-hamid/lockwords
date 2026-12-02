## 1. Server
- [x] 1.1 Tests first: `test/unit/templates-checks.test.ts` (shape, counts, duplicates, kinds per level, mix, CSV) and `test/unit/templates-agent.test.ts` (the loop with fake writer and judges, the prompts). Run them, see them fail.
- [x] 1.2 `src/templates/shape.ts`, `checks.ts`, `csv.ts`, `review.ts`.
- [x] 1.3 `src/templates/prompts.ts`, `agent.ts`, `models.ts` (the real model calls, with cost counting).
- [x] 1.4 Scripts: `scripts/templates-make.ts`, `templates-check.ts`, `templates-review.ts`.
- [x] 1.5 Run it for real: `en-b1-b2-work` first, its CSV for Hamid, then the other eight. `test/unit/templates-files.test.ts` checks the nine files.

## 2. Docs
- [x] 2.1 `src/templates/README.md` (how to make a new template), `apps/server/CLAUDE.md`, `docs/v2/contract.md` section 2, `docs/roadmap.md`.

## 3. Rollout
- [ ] 3.1 Quick check (unit tests, typecheck, lint, `openspec validate`), PR into `v2`, merge when CI is green.

## 4. Follow-up: the six that did not pass (second PR)
- [x] 4.1 Tests first: fewer rounds, judge only, a fixed deck under the wrong number, the C1 level text.
- [x] 4.2 Rule texts made clearer once: a C1 level text of its own; what a `word` and a `collocation` are; a debatable kind or band is `should`, never `must`; at most 2 items per deck used only in British or only in American English.
- [x] 4.3 One more round on five templates, two on `en-c1-c2`. Before and after scores are in the PR.

## Notes
- Not done: 4 of the 9 templates still do not pass the judges' bar (no "must" fix and a mean of 85): `en-a2-b1` 85, `en-b1-b2` 84, `en-b2-c1` 84, `en-c1-c2` 75. Their last "must" fixes were made but not judged again. On `en-c1-c2` the two judges disagree about the level itself (88 and 62) after the rule was made clearer once; more rounds will not settle that. Hamid reads it and decides.
- Not done: a code check of frequency ranks. The repo has no full frequency list (only the word-test pages), so the ranks of `docs/vocab-engine.md` 2.2 are in the prompts and the judges check them.
