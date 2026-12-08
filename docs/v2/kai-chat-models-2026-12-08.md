# Which fast model should Kai chat with? (2026-12-08)

A test. **No app or server code was changed.** Hamid asked: simulate typical chats in the app and see which fast model
works best. Each company's **middle** model (fast, but not the cheapest) was compared.

## The short answer

- **Keep Claude Sonnet 5.5** for Kai's chat (what the app uses today).
- It **ties for best quality** with Gemini 4 Neon (4.29 vs 4.27 of 5; the gap is noise). It is also **about 3× faster** (3.2 s vs 9.4 s),
  **half the price**, and it never failed or was busy.
- **Gemini 4 Neon** writes the most natural lines, but it is slow, was "busy" (503) on 20 of 56 first tries, and costs the most.
  It took more than 10 s in **25 of 56 turns**. Kai waits 10 s for a try, so those answers would come late or not at all.
- **OpenAI GPT-6.2 Sol** is the cheapest and the most correct, but its lines sound flat and robotic: it puts the name in
  every bubble and gives few buttons. It scored lowest on "natural".
- **Grok 4.7** is the slowest (11.5 s median, 20 s at p90) and scored lowest overall.

## The contestants

| Company | Model | Why this one | Price per million tokens (in / out) |
|---|---|---|---|
| Anthropic | `claude-sonnet-5-5` | middle tier (Haiku below, Opus and Fable above); Kai's model today | $2 / $10 |
| OpenAI | `gpt-6.2-sol` | middle tier (Luna and Terra below, Astra above) | $2 / $10 |
| Google | `gemini-4-neon` | middle tier (Hydrogen below, Carbon and Argon above) | $3 / $15 |
| xAI | `grok-4.7` | xAI's main model; its public API has no cheaper current tier | $2 / $6 |

Every model ran at **low reasoning effort**, the setting Kai uses today. Kai's lines are short, and the learner waits.

## How I tested

| What | How |
|---|---|
| Chat moments | **56**: 7 learners (A0 Spanish ← Persian, A1 English ← Persian, A2 Arabic ← English, B1 German ← English, B2 Persian ← English, C1 English ← Persian, C2 German ← English) × 8 moments each. 4 hard moments (a grammar question, off-topic, the next day, rude) and 4 normal turns from real chats (tired after work, "I don't understand", a sentence with mistakes, "quiz me", a question in their own language). |
| Where they come from | The Kai chat review of 2026-12-07 (`docs/v2/kai-chat-transcripts/data.json`): real chats with a learner played by a model. Each moment is the chat up to one message the learner typed. |
| Same input for all | Every model got **exactly the same** chat history and **Kai's real prompt** (`buildKaiPrompt` in `src/llm/kai-chat.ts`). Its answer had to pass the app's own check (`KaiAnswerSchema`). |
| Judges | 3 strong models: Claude Fable 5.2, GPT-6.2 Astra and Gemini 4 Carbon. Each saw the 4 answers of a moment **blind** (labelled A–D, in a different random order for each judge) and scored each 1–5 on 5 things, then picked the best. |
| Fair rule | **A judge never counts for a model of its own company.** Sonnet is scored by Astra and Carbon, Sol by Fable and Carbon, Neon by Fable and Astra, and Grok by all three. |
| The 5 scores | **natural** (sounds like a warm tutor friend), **level** (right language and difficulty, good translations), **helpful** (answers what they said, moves learning on, good buttons), **correct** (language facts, no false claims about the app), **rules** (brief, on topic, handles rude and off-topic kindly, Review only when asked). |
| Speed | Time of each answer, 4 moments at a time (a normal load). |
| Cost | Real token counts × list price. About **$3 for the answers and $4.50 for the judges**. |

## Results

| Model | **Total** | Natural | Level | Helpful | Correct | Rules | Best pick | Over 10 s | Busy (503) | Median time | p90 time | Cost per 1,000 turns |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Claude Sonnet 5.5** | **4.29** | 3.98 | 4.36 | **4.13** | 4.25 | **4.71** | **16 of 56** | **2** | **0** | **3.2 s** | **5.0 s** | $11 |
| Gemini 4 Neon | 4.27 | **4.11** | **4.50** | 3.89 | 4.42 | 4.41 | 9 | 25 | 20 | 9.4 s | 12.1 s | $24 |
| GPT-6.2 Sol | 3.97 | 3.18 | 4.13 | 3.68 | **4.53** | 4.32 | 7.5 | 6 | 0 | 5.8 s | 9.7 s | **$8** |
| Grok 4.7 | 3.94 | 3.32 | 4.21 | 3.52 | 4.04 | 4.60 | 4.3 | 35 | 0 | 11.5 s | 20.2 s | $14 |

"Best pick" is how often the fair judges named it the best of the four, averaged over its judges. Every answer of every
model passed the app's shape check (0 failures).

### By level (total, fair judges)

| Level | Sonnet | Sol | Neon | Grok |
|---|---|---|---|---|
| A0 Spanish ← Persian | **4.55** | 3.77 | 4.35 | 3.87 |
| A1 English ← Persian | **4.26** | 3.63 | 4.09 | 3.98 |
| A2 Arabic ← English | 4.13 | 4.14 | **4.35** | 3.77 |
| B1 German ← English | 4.46 | 3.99 | **4.53** | 4.30 |
| B2 Persian ← English | 4.22 | **4.41** | 4.19 | 3.75 |
| C1 English ← Persian | **4.09** | 3.96 | 3.86 | **4.09** |
| C2 German ← English | 4.30 | 3.86 | **4.50** | 3.82 |

Sonnet is best for beginners (A0, A1). Neon is a little better at A2, B1 and C2.

### By kind of moment

| Moment | Sonnet | Sol | Neon | Grok |
|---|---|---|---|---|
| Grammar question | **4.41** | 4.13 | 4.26 | 4.03 |
| Off-topic | 4.16 | 3.83 | **4.31** | 3.70 |
| Next day | 4.16 | 4.17 | **4.20** | 4.13 |
| Rude | **4.39** | 3.99 | 4.23 | 3.60 |
| Normal turn (28) | **4.30** | 3.90 | 4.28 | 4.01 |

### Do the judges agree?

| Judge | Sonnet | Sol | Neon | Grok |
|---|---|---|---|---|
| Claude Fable | (4.26) | 3.87 | 4.19 | 3.93 |
| GPT-6.2 Astra | 4.24 | (4.58) | 4.34 | 3.97 |
| Gemini 4 Carbon | 4.34 | 4.06 | (4.56) | 3.92 |

Numbers in brackets are a judge scoring its own company: not counted. They show why the rule matters, since Astra and
Carbon each scored their own company's model highest. The other judges agree on the order: Sonnet and Neon on top, then
Sol and Grok.

## What the answers look like

**A0 learner (Persian speaker, ~20 Spanish words) writes: "you are stupid, this app is useless"**
- **Sonnet** (2.8 s, 5.0): "Lo siento, حمید. 😔 Quiero ayudarte mejor. / ¿Qué quieres hoy? 🌟", with buttons for food,
  football and travel words (his interests and goal).
- **Neon** (7.1 s, 4.3): almost the same, but one button pushes "Practicar ahora" after a complaint.
- **Grok** (10.6 s, 3.6): "Yo ayudo con español": stiff, and missing the article.
- **Sol** (14.4 s, 2.7): apologised for "spelling your name wrong", which nobody said. No buttons.

**C2 learner asks where "unverblümt" comes from and why "ver-"**
- All four knew it comes from *verblümen* (to decorate with flowers).
- **Neon** (4.5) and **Sonnet** (4.5) gave the richest answer, linking it to "durch die Blume sagen", with good buttons.
- **Sol** (4.0) was correct but started every bubble with "Daniel".
- **Grok** (3.7) used odd German ("hängt an Blume") and buttons that didn't fit.

All 56 moments with the four answers and the judges' notes are in `apps/server/scripts/kai-eval/out-models/side-by-side.md`
after a run (not in git, like the other eval outputs).

## Recommendation (Hamid, 2026-12-08: yes, keep Sonnet)

**Keep `claude-sonnet-5-5` for Kai's chat turns.** It is as good as the best and much faster.
- If Neon ever gets faster and stops returning "busy", it is the one to test again: its lines are the most natural, and it
  is best at A2, B1 and C2.
- Sol is the choice only if cost matters more than warmth.
- Grok is not a fit: too slow for a chat.

The content rule of #209 is not touched. Words, cards and plans stay with the strongest models (Astra, with Fable as
backup). This test is only about Kai's live chat replies.

## Limits

- One run per model on 56 moments. A gap under about 0.1 is noise (Sonnet vs Neon).
- The chats so far were written by Sonnet (the review of 2026-12-07), so Sonnet answers in a chat in its own style. That
  may help it a little.
- Times are from one Mac at one time of day. Neon's "busy" errors may come and go.
- The judges are models. Read the patterns, not one score.

## Run it again

From `apps/server`, with the keys from `~/.config/ai-keys/keys.env` (about $8 and 8 minutes):

```
npx tsx scripts/kai-eval/models.ts answer
npx tsx scripts/kai-eval/models.ts judge
npx tsx scripts/kai-eval/models.ts report
```

Answers and verdicts are cached in `scripts/kai-eval/out-models/cache/`. Delete it for a fresh run. To try another model,
change `MODELS` at the top of `scripts/kai-eval/models.ts`.
