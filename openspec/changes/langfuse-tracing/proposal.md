# Proposal

## Why
The prompts sit inside code, so Hamid cannot read or change them, and we cannot see what each AI call did, how long it took or what it cost. The guide planned one AI client with Langfuse; it was never built. Hamid asked for it (2026-12-02).

## What Changes
- One AI client (`src/llm/client.ts`): get the prompt, call the model, check the answer with its Zod shape, retry once, and trace the call.
- Prompts for the three main tasks (`make_deck`, `use_it_feedback`, `kai_reply`) are managed in Langfuse: Hamid can read them, see versions and change them. The prompt in code is the fallback when Langfuse is off or down.
- Each AI call is traced: task, model, prompt version, time, tokens, result (ok or failed), no email, no token.
- Off when no keys are set, so the code can merge before Hamid has an account.
- Epic: 9 Launch prep (AI quality).

## Out of scope
The other 8 AI tasks (one per later change), a prompt editor in the app, live A/B tests, Android and web, user scores in Langfuse.

## Analytics events
None.

## Figma
None. Easy mode and other languages: nothing changes for learners.

## Capabilities

### New Capabilities
(`ai/server` is created by change `ai-evals`; this change adds to it.)

### Modified Capabilities
- `ai/server`: AI calls go through one client and are traced; prompts can be managed in Langfuse.

## Impact
`apps/server/src/llm/` (new `client.ts`, the three tasks move onto it), env names `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_HOST`. Needs the change `ai-evals` merged first, so a prompt edit in Langfuse can be checked. Hamid creates the Langfuse project.
