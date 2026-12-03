# Proposal

## Why
Nothing checks the quality of our AI prompts. A prompt or model change can make decks, Use it checks or Kai replies worse and we would only find out from a user. The only checks today are hand-run scripts (`apps/server/scripts/*-try.ts`). Hamid asked for evals (2026-12-02), and they must exist before prompts can be edited in Langfuse (change `langfuse-tracing`).

## What Changes
- An eval set of 10 cases for each of the three main AI tasks: make a deck, check a Use it sentence, and Kai's reply to typed text.
- A command `npm run evals` in `apps/server` that runs the cases on the real model, checks each answer with plain rules, prints a table, and saves the result. It fails when the pass rate falls below the saved baseline.
- The same command runs with the stand-in model in CI, so the runner itself is tested. Real runs are on demand and in the overnight full pass (they cost cents, not CI minutes).
- Epic: 9 Launch prep (AI quality).

## Out of scope
A second model as judge (later), evals for the other 8 AI tasks (later, one task per change), a dashboard, Langfuse datasets, Android and web.

## Analytics events
None.

## Figma
None. Easy mode and other languages: cases include non-English learners (Persian, Spanish), because the deck bug on 2026-11-23 was a language bug.

## Capabilities

### New Capabilities
- `ai/server`: the AI tasks have eval sets and a runner that blocks a drop in quality.

### Modified Capabilities

## Impact
New `apps/server/evals/<task>/cases.json`, `apps/server/evals/baseline.json`, `apps/server/scripts/evals.ts`, a script in `apps/server/package.json`, a short section in `apps/server/src/llm/README.md`. No change to what learners see.
