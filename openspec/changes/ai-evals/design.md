# Design

## Context
Prompts and Zod shapes live in `apps/server/src/llm/` (see README there). `fixture.ts` is the stand-in used by tests. The `*-try.ts` scripts call the real API by hand and print, but check nothing. See proposal.md.

## Goals / Non-Goals
**Goals:** a check anyone can run in one command; plain rules, no second model; cheap enough to run before every prompt change.
**Non-Goals:** judging style or taste (Hamid reads samples in the saved result file); all tasks at once.

## Decisions
- **Rules, not a judge model.** Rules are free, stable and explain every failure. A judge model is later, when rules cannot see a problem. Alternative: LLM judge now: costs more and can drift.
- **Cases are data (JSON), rules are code.** A case names its rules by id; the rules live in one file with tests. Hamid can read and add cases without code.
- **Real run on demand, fixture run in CI.** Real runs cost cents and need the key (start with the local-server rule: keys from `~/.config/lockwords/secrets.env`, never printed). CI only proves the runner works.
- **Baseline is a file in git.** Quality can only go down when a PR says so.

## Risks / Trade-offs
- A model answer varies between runs → each case runs once; a failed case is rerun once before it counts as failed.
- Ten cases cover little → they grow every time we find a bad answer in real use.
