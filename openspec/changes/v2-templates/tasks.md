## 1. Server
- [ ] 1.1 Tests first: `test/unit/templates-checks.test.ts` (shape, counts, duplicates, kinds per level, mix, CSV) and `test/unit/templates-agent.test.ts` (the loop with fake writer and judges, the prompts). Run them, see them fail.
- [ ] 1.2 `src/templates/shape.ts`, `checks.ts`, `csv.ts`, `review.ts`.
- [ ] 1.3 `src/templates/prompts.ts`, `agent.ts`, `models.ts` (the real model calls, with cost counting).
- [ ] 1.4 Scripts: `scripts/templates-make.ts`, `templates-check.ts`, `templates-review.ts`.
- [ ] 1.5 Run it for real: `en-b1-b2-work` first, its CSV for Hamid, then the other eight. `test/unit/templates-files.test.ts` checks the nine files.

## 2. Docs
- [ ] 2.1 `src/templates/README.md` (how to make a new template), `apps/server/CLAUDE.md`, `docs/v2/contract.md` section 2, `docs/roadmap.md`.

## 3. Rollout
- [ ] 3.1 Quick check (unit tests, typecheck, lint, `openspec validate`), PR into `v2`, merge when CI is green.
