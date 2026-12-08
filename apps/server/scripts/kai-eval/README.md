# Kai chat eval

Real chats with Kai at every level, played by a learner model and scored by a judge model. Run it before every
change to a Kai prompt or to the Kai tab rules (the Kai chat review, `docs/v2/kai-chat-review-2026-12-07.md`, proposal 17).

- `learners.ts`: 7 learners, A0 to C2, with their words and a persona (Spanish/Persian, English/Persian, Arabic/English,
  German/English, Persian/English).
- `lib.ts`: Kai's real prompts and checks (`src/llm/kai-chat.ts`, `src/llm/kai-opener.ts`, the use-it judge). The Kai tab
  rules of `src/kai/tab.ts` run here in memory, with no database: keep them in step when the tab changes.
- `run.ts openers | chats | edges [learner id]`: writes `out/*.json`. `judge.ts openers | chats | edges`: scores them
  (gpt-5; the learner is gpt-5-mini). `report.ts`: prints the scores and writes `out/transcripts.md`.

Needs `ANTHROPIC_API_KEY` and `OPENAI_API_KEY` (from `~/.config/ai-keys/keys.env`). From `apps/server`:

```
npm run kai:eval            # everything, about $5 to $8 and 10 minutes
npm run kai:eval -- A0-es-fa   # one learner, about $1
```

The first full run (2026-12-07, before the fixes) scored 3.7 of 5 overall. Compare the new numbers with it.

`models.ts` compares chat models instead: one middle model per company answers the same 56 chat moments with Kai's real
prompt, and three judges score them blind (never their own company). Report of the first run:
`docs/v2/kai-chat-models-2026-12-08.md`.
