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

## Notes
- Not done: 6 of the 9 templates did not pass the judges' bar after 3 rounds (scores 78 to 86, bar: 85 and no "must" fix). Their last "must" fixes were made, but not judged again. More rounds cost about $3.50 each per template; Hamid decides after he has read them. `en-c1-c2` (78) is the weakest: one judge finds many of its items too easy for C1.
- Not done: a code check of frequency ranks. The repo has no full frequency list (only the word-test pages), so the ranks of `docs/vocab-engine.md` 2.2 are in the prompts and the judges check them.
