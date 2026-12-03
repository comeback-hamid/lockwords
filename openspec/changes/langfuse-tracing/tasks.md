# Tasks

## 1. Server
- [ ] 1.1 Tests first: no keys means no network call and the code prompt; a failed fetch falls back; a trace holds no email or token; a wrong shape is tried twice. See them fail.
- [ ] 1.2 Add `src/llm/client.ts` (fetch prompt with 60 s cache, call, check, retry once, trace) with the Langfuse web API through plain `fetch`. Verify: the client tests pass.
- [ ] 1.3 Move `make_deck` onto the client. Verify: its tests and `npm run evals` for that task are unchanged.
- [ ] 1.4 Move `use_it_feedback` onto the client. Same verify.
- [ ] 1.5 Move `kai_reply` onto the client. Same verify.
- [ ] 1.6 Name the three env vars in `.do/app.yaml` (no values); write the runbook (edit a version, run evals, move the label, move it back) in `docs/architecture.md`; update `docs/roadmap.md` and `apps/server/src/llm/README.md`. Verify: `openspec validate --all --strict`.

## 2. Rollout
- [ ] 2.1 Not done: the Langfuse project and keys. Hamid creates them (EU or US region) and puts the keys in `~/.config/lockwords/secrets.env`; then we upload the three prompts as version 1 and check one trace.
- Not done: the other 8 AI tasks. One task per later change.
