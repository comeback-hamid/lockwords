# Design: kai-note-talk

The design of this change is in `openspec/changes/kai-daily-note/design.md`, written once for both halves of step 1:

- **D10** Options are typed, and built by the server (the option kinds, their order under a note, who answers each tap).
- **D11** Never a dead end, kept by the server (the new `ending()`, the fill rules, the dropped thanks and OK options, the exceptions).
- **D12** A good stop, kept by the server (the turn count, the closing line, the one "Keep going" option).
- **D13** Make a sentence, and kind corrections (the new next steps; the count rule is unchanged).
- **D9c** Events and comparing before with after. **D9d** The eval.

## Context

See `kai-daily-note/design.md`, "Context".

## Goals / Non-Goals

**Goals:** the server decides how many options there are, which kinds, and when the talk closes. The prompt only writes words.
**Non-Goals:** step 2, step 3, any SRS change.

## Decisions

Only what is not in the shared design:

- **Flag `KAI_TALK=false`** puts back today's `ending()` and today's sentence buttons, with no deploy.
- **Order of work:** the pure rules first (`options.ts`, `stop.ts`), then `tab.ts`. The `kai-eval` mirror (`scripts/kai-eval/lib.ts`) changes in the same PR.
- **Old lines in the chat** have options with no kind. A tap on one of them is handled as today (by its text).

## Risks / Trade-offs

- **The closing comes too early for a learner who wants to go on** → one tap on "Keep going" continues, and `kai_chat_went_on` against `kai_chat_closed` shows how often. If most go on, the number 3 is raised (Hamid's call).
- **The model still ends every line with a question** → the prompt changes, and the eval counts lines that end with a question (bar: under half of Kai's answers).
- **A thanks option in a language with no entry in the list** → the eval's edge cases count them; the list grows.
