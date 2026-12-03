# Design

## Context
Each task calls `claude.ts` with its own prompt and its own error handling (the README of `src/llm/` says "one client" but none exists). See proposal.md.

## Goals / Non-Goals
**Goals:** one place for fetch, call, check, retry and trace; prompts Hamid can read and version.
**Non-Goals:** moving all 11 tasks now; a prompt editor in our own app.

## Decisions
- **Code prompt is the default, Langfuse overrides it.** Nothing breaks if Langfuse is slow or off. Alternative: Langfuse only: a down service would stop decks.
- **Prompts are cached in memory for 60 seconds.** A fetch on every call would add a delay and a failure point.
- **A prompt edit in Langfuse changes live behavior with no deploy.** So Hamid edits a new version, runs `npm run evals`, then moves the `production` label. Written in the runbook (`docs/architecture.md`).
- **Three tasks first.** They are the same three as the evals, so every moved task has a check.

## Risks / Trade-offs
- An edit in Langfuse can make answers worse → evals first, and the label can be moved back at once.
- Prompts may hold learner text in traces → traces send the prompt with variables left as names, not filled values.
- Iran: Langfuse is called from the server (Frankfurt), not from the phone, so the block list does not matter.
