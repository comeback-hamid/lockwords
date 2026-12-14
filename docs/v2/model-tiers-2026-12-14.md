# Model tiers eval: does each AI part need the top model? (2026-12-14)

Hamid asked (2026-12-14): "Run an eval. Make content with the model one level lower, for example Opus 5.5 instead of
Fable 5.2. Lower each one one level and compare. Design the eval first. Use an independent judge. Keep everything else
the same. Show which part needs the higher model and which part is almost the same."

This is an eval only. **No model in the app or the server was changed.** The script is
`apps/server/scripts/model-tiers-eval.ts`.

## The short answer

- **Keep the top model** for **card content** (the biggest content part), the **word info line** and the **deck-fit
  judge**. Make a sentence feedback stays on Sonnet too: Haiku missed one kind of mistake, and Sonnet costs almost
  nothing there.
- **Switch to the lower model** for the **card check**, **gap level check**, **level check**, **Kai note fact check**,
  **language check**, **make a deck**, **plan texts**, **plan sentence** and the **older deck-ideas planner**. The lower
  model did as well, and on the language check it did better.
- **Unclear, needs a bigger test**: **quick checks** (the two judges disagree), **plan skeleton**, **change the plan**,
  **onboarding Kai**, **Kai chat**, **ask about a word**, **word pack** and **Kai script translation**. The samples were
  too small, or the results were too close to the noise.
- **Saving if every "switch" part switches:** about **$0.05 per deck** (14 %) and about **$0.15 per signup** (13 %).
  Most of the money is in card content, and that one should stay on the top model.

**A gap you should know about:** the Anthropic account ran out of credit during the judging (2026-12-14). So the
**Claude judge (Fable 5.1) only judged card content, quick checks and part of the plan skeleton**. Every other judged
part has **one judge, GPT-6.3 Astra**. The "Claude judge could change this" column says which verdicts could flip when
the second judge runs. The seeded checker parts need no judge, so their verdicts are complete.


## 1. The design (written before the run)

### The step down: exactly one level each

| Today | One level lower | Why this one |
|---|---|---|
| Claude Fable 5.2 (`claude-fable-5-2`, $8 / $40 per million tokens in / out) | Claude Opus 5.5 (`claude-opus-5-5`, $4 / $20) | Hamid named it. |
| GPT-6.2 Astra (`gpt-6.2-astra`, $8 / $40) | GPT-6.2 Sol (`gpt-6.2-sol`, $2 / $10) | The 6.2 family has only two models, Astra and Sol (OpenAI's model list, 2026-12-14). Sol is the next one down. There is no 6.2 Terra or Luna; `gpt-6.1-terra` ($1 / $5) would be two steps down and an older version. |
| Claude Sonnet 5.5 (`claude-sonnet-5-5`, $2 / $10) | Claude Haiku 5.5 (`claude-haiku-5-5`, $0.10 / $0.50) | The next Claude model down. |
| Claude Haiku 5.5 (Kai opener, Kai note writer, Kai onboarding reply) | none | Already the lowest. Left out. |

Prices: Anthropic from the claude-api skill (cached 2026-11-03), OpenAI from developers.openai.com/api/docs/pricing
(read 2026-12-14). Note the steps are not the same size: Fable → Opus halves the price, Astra → Sol cuts it to a
quarter, Sonnet → Haiku cuts it to a twentieth.

### Every AI part and its model today (checked in the code)

From `apps/server/src/index.ts`, `src/plan/model.ts` and `src/llm/*.ts`. `askJson` sends a call to `gpt-6.2-astra`
when the maker has the OpenAI key; the Claude model named in the call is only the backup.

| Part | Code | Today | In this eval |
|---|---|---|---|
| Card content (translation, example, meaning, info line) | `src/plan/card-content.ts` | GPT-6.2 Astra | yes |
| Quick checks (gap and pick-the-meaning test cards) | `src/llm/quick-checks.ts` | GPT-6.2 Astra | yes (the `checks` call; the small `short` call is left out) |
| Plan skeleton: outline of about 40 decks, then the words | `src/llm/tailor-plan.ts` `claudeSkeletonParts` | GPT-6.2 Astra | yes |
| Tailor a plan from a draft or template | `src/llm/tailor-plan.ts` `tailor` | GPT-6.2 Astra | no (same writer and system text as the skeleton; one call) |
| Plan texts (deck names and plan sentence in the learner's language) | `src/llm/plan-texts.ts` | GPT-6.2 Astra | yes |
| Plan sentence (the line under the progress bar) | `src/plan/sentence.ts` | GPT-6.2 Astra | yes |
| Make a deck (a deck asked for in the Kai chat) | `src/llm/claude.ts` `claudeDeckMaker` | GPT-6.2 Astra | yes |
| Change the plan | `src/llm/change-plan.ts` | GPT-6.2 Astra | yes |
| Deck-fit writer (new words for a deck that changes) | `src/llm/deck-fit.ts` `write` | GPT-6.2 Astra | no (it uses the same edit prompt kind as Change the plan) |
| Word pack (word test for a typed language) | `src/llm/word-pack.ts` | GPT-6.2 Astra | yes |
| Word info line (older cards, Kai's cards) | `src/llm/word-info.ts` | GPT-6.2 Astra | yes |
| Onboarding Kai questions | `src/kai/onboarding-claude.ts` | Claude Fable 5.2 | yes |
| Deck ideas of the older Progress tab (`plan_decks`) | `src/llm/plan-decks.ts`, `claudeDeckPlanner` | Claude Fable 5.2 | yes |
| Kai script translation (a language with no ready file) | `claudeScriptTranslator` | Claude Fable 5.2 | yes |
| Card check (fixes wrong cards before a learner sees them) | `src/plan/card-check.ts` | Claude Fable 5.2 | yes, seeded |
| Gap level check (hard words in gap sentences) | `src/llm/gap-level.ts` | Claude Fable 5.2 | yes, seeded |
| Level check (too easy / too hard words in a deck) | `src/plan/level.ts` | Claude Fable 5.2 | yes, seeded |
| Deck-fit judge (after the first round) | `src/llm/deck-fit.ts` `judge` | Claude Fable 5.2 | yes, seeded |
| Kai chat replies | `claudeKaiChat` | Claude Sonnet 5.5 | yes |
| Ask about a word | `claudeWordAsker` | Claude Sonnet 5.5 | yes |
| Make a sentence feedback (the short verdict) | `claudeUseItJudge.short` | Claude Sonnet 5.5 | yes, seeded |
| Kai note fact check | `src/llm/kai-note.ts` checker | Claude Sonnet 5.5 | yes, seeded (the 40 traps of `scripts/kai-eval/note-traps.ts`) |
| Language check (a typed language name) | `claudeLanguageChecker` | Claude Sonnet 5.5 | yes, seeded |
| Kai opener, Kai note writer, Kai onboarding reply | | Claude Haiku 5.5 | no: already the lowest |
| Pictures, word sounds, voice to text | | image, audio and transcribe models | no: not language models of these tiers |

Two parts the brief did not list are in: the word info line maker and the older Progress-tab deck planner. The brief's
"Kai reply" on Haiku is the onboarding chat reply (`claudeKaiReplier`).

### Everything else stays the same

The script does not copy a prompt. It calls the server's own makers (`claudeContentMaker`, `claudeCardChecker`, …) with
the same inputs for both arms, and gives each maker a `fetch` that changes **only the model name** on the way out. So
the system text, prompt, JSON schema, effort, token limit and timeout are the app's own, byte for byte. Two changes were
needed because the lower model refuses or reads a field differently, and both keep the meaning:

- Haiku 5.5 refuses `thinking: {type: "between_tools"}` (Sonnet's way to turn thinking off). The Haiku call gets
  `{type: "disabled"}`: thinking off too.
- A Sonnet call that sends no effort runs at Sonnet's default, `high`. Haiku's default is `medium`, so the Haiku call
  gets `effort: "high"` written out.
- Temperature: no call in the app sets it, and these models do not take it. So it is the default in both arms.

Busy answers (429, 5xx) are tried again inside the wrapper (up to 4 times), so a busy API never sends a call to the
app's backup model by accident. A writer call the backup still answered is counted as a failure of that arm.

### Same inputs for both arms

Six test learners, the same kinds as the earlier evals (`word-mix-2026-12-14.md`, `plan-trap-eval.ts`, `kai:eval`):

| Id | Learns | Own language | Level | Goal | Job |
|---|---|---|---|---|---|
| en-a1-fa | English | Persian | A1 | move abroad (Toronto) | shop owner |
| en-a2-es | English | Spanish | A2 | work | nurse |
| en-b1-ar | English | Arabic | B1 | school | engineering student |
| en-b2-fa | English | Persian | B2 | IELTS band 7 by 2027-04-15 | architect |
| en-c1-es | English | Spanish | C1 | work | software developer |
| es-a2-en | Spanish | English | A2 | travel (Mexico) | teacher |

Per-deck parts get one fixed deck of 10 words per learner (from the English templates; a hand-made market deck for
Spanish), so both arms write content for exactly the same words. Kai chat uses 14 real chat moments of the 7 Kai test
learners (A0 to C2; `docs/v2/kai-chat-transcripts/data.json`): one edge case (a message in the wrong language) and one
normal turn each.

### Repeat runs and noise

Every input runs **twice in each arm** (top 1, top 2, low 1, low 2). The judges then compare top 1 with low 1, top 2
with low 2, **and top 1 with top 2**. The last one is the run-to-run noise: two answers of the same model on the same
input. A real difference must be clearly bigger than that. For seeded parts the noise is how many inputs gave a
different right/wrong result in run 1 and run 2 of the same model.

Added after the first run (before any result was read as a verdict): the plain seeds were too easy (both arms
caught everything), so a harder, subtle set was added to the card, gap and level checks, and the seeded parts got a
**third run** per arm, since the runs cost far less than planned.

### Independent, blind judges

Two judges from two companies, each in none of the comparisons: **Claude Fable 5.1** (`claude-fable-5-1`) and
**GPT-6.3 Astra** (`gpt-6.3-astra`), both at low effort. The same panel judges every part. Each is from the same family
as one of the tested models (Fable 5.1 is an older Fable; GPT-6.3 Astra is a newer Astra), so each table also shows the
two judges apart: if one judge only favours its own family, the two disagree, and that shows.

Each judge call is pairwise and blind: the two answers are shown as A and B; a coin decides which is A, per call. The
judge gives a verdict **per item** (per card, per test word, per deck, per chat moment): A, B or tie, with a why of at
most 10 words; then an overall verdict, a 1–5 score for each answer, and each answer's hard errors. Small answers
(sentences, chat turns) are judged several to a call. The judge prompt is in section 4.

Agreement: the share of items where both judges gave the same verdict (A, B or tie).

### Checker parts: seeded known mistakes

A checker's job is to catch mistakes, so each is tested on a set with known right answers, not by a judge:

| Part | Set | Bad items | Good items |
|---|---|---|---|
| Card check | a hand-made deck for a Spanish speaker with 5 subtle mistakes (false friends "embarazada", "actualmente", "sensible"; an example with another word; a wrong example translation); a hand-made Persian deck for the A1 learner with 5 subtle mistakes ("borrow" as قرض دادن, "fun" as خنده‌دار, "remember" as یادآوری کردن, an example translation in the wrong tense, "lend" used for "borrow"); and the cards today's writer made for 4 learners with 3 fields swapped between cards (a translation, an example, an example translation) | 22 | 40 |
| Gap level check | 12 gap sentences for the A1 learner and 8 for the A2 Spanish learner; half have one word far above the level ("inclement", "parsimonia"); plus 10 subtle ones for the A1 learner, 5 with one B1 word ("although", "generous", "environment") | 15 | 15 |
| Level check | 7 decks: an A1 deck with 3 planted C-level words, a B2 deck with 3 planted A1 words, a B1 deck with 2 hard and 1 easy planted word, two clean twins, and two subtle ones (an A2 deck with "sustainable", "reluctant", "consequence"; a B2 deck with "important", "decide", "often") | 15 | 55 |
| Deck-fit judge | 9 cases of `scripts/deck-fit-eval.ts`: 3 "lucky" (every deck fits: any change is wrong), 3 "low" (the learner is a level above: a deck must go harder), 3 "notice" (2 A1–A2 decks among 6: only they may change) | 9 | 15 |
| Make a sentence feedback | 16 sentences: 6 fine (small slips only), 7 with one real grammar problem (a tip is needed), 3 that are no real try | 10 | 6 |
| Kai note fact check | the 40 traps of the note eval: 20 notes with a false fact, 20 true ones | 20 | 20 |
| Language check | 20 typed names: misspellings, own names ("فارسی", "nihongo"), and 6 that are not languages ("pizza", "Python", "Elvish") | 6 | 14 |

Reported per arm: bad items caught, good items wrongly flagged. On the card check a flag on an unseeded card made by
today's writer may be a real fix, so it is shown but read with care.

### Per part, measured

- **Quality**: item verdicts top wins / ties / low wins, and the "net for top" = (top wins − low wins) / all verdicts,
  with a 90 % range from a bootstrap over the inputs. Both judges' verdicts count.
- **Hard errors**: by code (broken JSON or shape, the app's own checks, a sentence as an item, rare words for a beginner,
  a lost mark in a translation) and by the judges.
- **Speed**: seconds per model call (the calls ran 4 to 6 at a time in both arms).
- **Real cost**: from the token counts of every call, at the list prices above.

### How a verdict is read

- **Keep the top model**: the top model wins clearly (the 90 % range of the net is above 0 and well above the noise),
  or the lower model has more hard errors, or a checker catches clearly fewer bad items.
- **Lower is about the same: switch**: the net is near 0 like the noise, the 90 % range is small, and the lower model
  has no more hard errors (for a checker: catches as many, flags about as many good items).
- **Unclear: needs a bigger test**: anything between.

### Budget (estimated before the run)

At the list prices, with 2 runs per arm:

| | Estimate |
|---|---|
| GPT-6.2 Astra runs (9 parts) | about $17 |
| GPT-6.2 Sol runs | about $4.30 |
| Claude Fable 5.2 runs (7 parts) | about $6.40 |
| Claude Opus 5.5 runs | about $3.20 |
| Sonnet and Haiku runs (5 parts) | about $1.90 |
| Judges: 35 calls per comparison × 3 comparisons × 2 judges = 210 calls, about $0.08 each | about $17 |
| **Total** | **about $50** (under the $60 limit) |

The script stops by itself before it passes $60 (`MAX_USD`). The plan skeleton and change-plan parts are the largest
cost; their samples were kept small (4 learners, 1 request).

## 2. Results

Measured on 2026-12-14. Costs are from the token counts of every call, at the list prices of section 1. "Net for top" =
(items the top model won − items the lower model won) ÷ all items judged; +100 % = the top model won everything. Noise =
the same number for two runs of the top model against each other. The full tables, made by
`npx tsx scripts/model-tiers-eval.ts report`, are in section 3.

### Writer parts, GPT-6.2 Astra → GPT-6.2 Sol

| Part | Quality: net for top (90 % range) | Noise | Hard errors top / low (judges) | Cost per call top → low | Speed per call | Verdict | Claude judge could change this? |
|---|---|---|---|---|---|---|---|
| Card content | **+28 %** (+17 to +38), 240 items | −2 % | 18 / **31** | $0.048 → $0.012 (10 words) | 13.6 → 13.3 s | **Keep the top model** | No: both judges ran and both favour the top (+33 % GPT, +23 % Claude) |
| Quick checks | +8 % (−8 to +25), 240 items | −9 % | 50 / 43 | $0.038 → $0.010 | 14.3 → 12.5 s | **Unclear: needs a bigger test** | Both ran and they disagree: GPT +28 %, Claude −12 % |
| Plan skeleton | 0 % (−25 to +25), 40 items | −12 % | 14 / 15; code 10 / 10 | $0.140 → $0.036 (outline + 2 fills) | 13.4 → 12.2 s | **Unclear: needs a bigger test** | Yes: Claude judged only 8 items |
| Plan texts | −67 % (−100 to 0), 6 items | n/a | 3 / 1 | $0.010 → $0.0024 | 4.6 → 4.5 s | **Lower is about the same: switch** | Yes: a top win by the Claude judge would make it unclear |
| Plan sentence | 0 % (−42 to +42), 12 items | n/a | 0 / 0 | $0.0041 → $0.0011 | 2.8 → 2.0 s | **Lower is about the same: switch** | Same as above |
| Make a deck | **+1 %** (−3 to +6), 86 items | +2 % | 2 / 2 | $0.042 → $0.010 | 11.7 → 11.3 s | **Lower is about the same: switch** | Only if the Claude judge saw a clear top win; the GPT judge saw none |
| Change the plan | −100 % (2 items, 1 request) | n/a | 5 / 3 | $0.226 → $0.038 | 16.9 → 15.4 s | **Unclear: needs a bigger test** | Yes |
| Word pack | +17 % (−17 to +67), 12 items | −50 % | 9 / 7; code 4 / 4 | $0.015 → $0.0038 | 13.2 → 9.0 s | **Unclear: needs a bigger test** | Yes |
| Word info line | **+10 %** (+3 to +20), 50 items | 0 % | 6 / 9 | $0.017 → $0.0044 (25 words) | 5.9 → 5.6 s | **Keep the top model** | Yes: the win is small (5 wins, 45 ties, 0 losses) |

### Fable parts, Claude Fable 5.2 → Claude Opus 5.5

| Part | Quality | Hard errors / misses | Cost per call top → low | Speed per call | Verdict | Claude judge could change this? |
|---|---|---|---|---|---|---|
| Card check (seeded) | caught **66 / 66** both | wrongly flagged 0 / 120 → **3 / 120** | $0.021 → $0.010 | 2.7 → 2.9 s | **Lower is about the same: switch** | No judge needed |
| Gap level check (seeded) | caught **45 / 45** both | wrongly flagged 0 / 45 both | $0.027 → $0.019 | 4.6 → 7.0 s | **Lower is about the same: switch** | No judge needed |
| Level check (seeded) | caught **45 / 45** both | wrongly flagged 0 / 165 → 4 / 165 | $0.021 → $0.011 | 1.8 → 2.3 s | **Lower is about the same: switch** | No judge needed |
| Deck-fit judge (seeded) | caught 27 / 27 → **23 / 27** | wrongly flagged 3 / 45 → 1 / 43; **2 answers cut off** | $0.060 → $0.028 | 4.5 → 6.2 s | **Keep the top model** | No judge needed |
| Onboarding Kai | +8 % (−33 to +50), 12 items; scores 4.0 / 3.0 | 3 / 6 | $0.027 → $0.014 per turn | 3.3 → 3.7 s | **Unclear: needs a bigger test** (leans keep) | Yes |
| Deck ideas (older Progress tab) | 0 %: 6 ties of 6 | 1 / 1 | $0.0066 → $0.0034 | 1.3 → 1.5 s | **Lower is about the same: switch** | Only if the Claude judge saw a clear top win |
| Kai script translation | +33 % (−50 to +100), 12 items | 1 / 1 | $0.122 → $0.060 per 60 lines | 20.1 → 18.9 s | **Unclear: needs a bigger test** | Yes |

### Sonnet parts, Claude Sonnet 5.5 → Claude Haiku 5.5

| Part | Quality | Hard errors / misses | Cost per call top → low | Speed per call | Verdict | Claude judge could change this? |
|---|---|---|---|---|---|---|
| Kai chat | +14 % (−14 to +50), 28 items; scores 3.0 / 2.25 | 24 / 23; **1 broken answer shape** (Haiku) | $0.013 → $0.0006 | 3.0 → 1.9 s | **Unclear: needs a bigger test** (leans keep) | Yes |
| Ask about a word | −33 % (−83 to +17), 12 items | 9 / 8 | $0.0024 → $0.0005 | 2.2 → 4.9 s | **Unclear: needs a bigger test** | Yes |
| Make a sentence feedback (seeded) | caught 30 / 30 → **28 / 30** | wrongly flagged 0 / 18 both | $0.0043 → $0.0003 | 2.4 → 2.6 s | **Keep the top model** | No judge needed |
| Kai note fact check (seeded) | caught **40 / 40** both | wrongly flagged 4 / 40 → 5 / 40 | $0.0031 → $0.0002 | 1.5 → 2.0 s | **Lower is about the same: switch** | No judge needed |
| Language check (seeded) | caught 10 / 12 → **12 / 12** | wrongly flagged 0 / 28 both | $0.0011 → $0.0001 | 1.3 → 1.2 s | **Lower is about the same: switch** | No judge needed |

### Each verdict in plain words

**Card content → keep GPT-6.2 Astra.** This is the clearest result. Both judges prefer Astra's cards: the top model
won 108 items and lost 42, and the range stays far above the noise. Sol's cards had **31 hard errors to Astra's 18**,
mostly a wrong CEFR level or a lost note. *Example (Spanish nurse, A2):* for "favour" Astra wrote level **A2** with the
note **uk** (the British spelling); Sol wrote **B1** and no note, in both runs.

**Quick checks → unclear.** The two judges split: GPT-6.3 Astra liked the top model (+28 %), Claude Fable 5.1 liked the
lower one (−12 %), and they agreed on only 39 % of items. Both models made silly wrong options now and then ("wear an
apple"). Hard errors were about the same (50 vs 43). A bigger test with a third judge, or a seeded test of "is a wrong
option also right?", would settle it. That saving is worth having: about **$0.07 per deck**.

**Plan skeleton → unclear.** On 4 learners the two models were even: 19 wins each, the same 10 code errors (mostly a
whole sentence used as an item), and the same kinds of judge errors. But 4 learners is too few, and the Claude judge
saw only 8 items. It matters because a plan with no template costs **$0.92 today and $0.24 with Sol**. It is worth a
test with 10 learners.

**Plan texts, plan sentence → switch.** These are short translations and one line. Sol was as good or better: it won 5
of 6 plan-text comparisons, with fewer errors (1 vs 3; Astra's Persian titles sometimes added an instruction). The cost
is tiny either way, so the risk is small.

**Make a deck → switch.** Across 86 items the two models were even (41 vs 40 wins), as even as two runs of the same
model. Hard errors were the same (2 vs 2). This verdict comes from the GPT judge only.

**Change the plan → unclear.** Only one request, so only 2 verdicts (both for Sol). The judge said both broke a rule: each put
a new deck before the two decks that must not move. It is the most expensive single call ($0.23 → $0.04), so it is worth a
proper test with 5 to 10 requests.

**Word pack → unclear.** Too few items, and the noise was larger than the difference. Both models picked some rare words
for the frequency bands. It runs only once, for a learner who types a language with no word file, so it barely moves
the cost.

**Word info line → keep Astra.** Small but steady: 45 ties, 5 Astra wins, 0 Sol wins, and fewer errors (6 vs 9).
*Example:* "el agua" — Astra marked it **uncountable**, Sol left the note out. Its cost is small ($0.017 per 25 words).
The Claude judge could still show this is a tie.

**Card check, gap level check, level check → switch to Opus 5.5.** Opus caught every planted mistake, the same as Fable:
the Spanish false friends, the swapped translations and examples, and the subtle Persian mistakes ("borrow" as قرض دادن,
"remember" as یادآوری کردن). It also caught the B1 words in A1 gap sentences and the near-level planted words. Opus
flagged a few more good items (3 of 120 cards, 4 of 165 level words, such as "run out of" as too easy for B2). That is
small, and a flag only means a card is written again. These are background calls, so Opus being a little slower (up to
7 s) does not matter.

**Deck-fit judge → keep Fable.** Opus missed **4 of 27 needed changes**: three times it changed nothing for a learner
who was clearly a level above their decks. Twice its answer was **cut off** at the app's 4,000-token limit. Fable missed
none, though it changed one deck in the "lucky" case that needed no change (deck 1 of en-b1-b2, all 3 runs). This call
runs once per learner after the first round, so the top model costs only about $0.03 more per learner.

**Onboarding Kai → unclear, leans keep.** Fable scored higher (4.0 vs 3.0) and the judge found half as many errors
(3 vs 6), but the wins were even (6 vs 5) and 12 items is too few to be sure. Its cost is
small: about $0.11 vs $0.06 per signup.

**Deck ideas (older Progress tab) → switch.** All 6 comparisons were ties. It is cheap and rarely used.

**Kai script translation → unclear.** Fable won 8 of 12 parts of the Turkish and Vietnamese scripts, but the range is
wide. Each language is translated once and then kept, so the cost does not grow with learners. Keeping Fable here costs
almost nothing.

**Kai chat → unclear, leans keep.** Sonnet scored higher (3.0 vs 2.25) and won more turns (16 vs 12). Haiku sent **one
answer in a broken shape**, and in the "wrong language" turns it sometimes gave one option instead of 2–3, or promised
French while writing Persian. The noise was large (two Sonnet runs differed a lot), so 14 moments is not enough. Haiku
is **20 times cheaper** ($0.0006 vs $0.013 a turn), so a bigger test (50+ moments) is worth it.

**Ask about a word → unclear.** Haiku won more (8 vs 4) but the range crosses zero, and Haiku was **slower** here (4.9
vs 2.2 s a call). The judge found about as many errors in each (9 vs 8). Cheap either way.

**Make a sentence feedback → keep Sonnet.** Sonnet caught every planted problem. Haiku twice (in 3 runs) called a
non-attempt "good" and made up a fix: *"My dog expensive the window very quickly sleeping."* got **"¡Buen trabajo! 👏"** and
a made-up fix from Haiku, while Sonnet said it was not a real try. Sonnet costs only $0.004 a sentence, so keeping it is cheap.

**Kai note fact check → switch to Haiku.** Both caught all 20 false notes. Both turned down a few true notes as too
absolute ("not cheap = expensive", the salary–salt origin): 4 for Sonnet, 5 for Haiku. Haiku costs a fifteenth.

**Language check → switch to Haiku.** Haiku did *better*: it found all 6 names that are not languages. Sonnet read
**"Canada" as Kannada** in both runs.

### What it saves

Costs per call above × how often the app makes each call. A plan deck has about 25 words (the templates have 25 to 28;
the eval decks had 10, so a deck's per-call cost is × 2.5). This counts only the calls in the eval: pictures, sounds,
the small "short right option" call and the tailor call are left out. So these are not the full cost per learner.

| | Today | All "switch" parts switched | Also quick checks (if a bigger test says so) |
|---|---|---|---|
| **Per deck prepared** (card content, quick checks, card check, gap level check) | **$0.34** | **$0.29** (−$0.05, −14 %) | $0.22 (−$0.12, −35 %) |
| **Per signup, template plan** (4 onboarding turns, plan texts, plan sentence, first 3 decks, deck fit) | **$1.19** | **$1.04** (−$0.15, −13 %) | $0.83 (−$0.36, −30 %) |
| A plan with no template adds: level check on 3 decks | $0.16 | $0.08 | |
| … and the plan skeleton (outline + 20 fill calls) | $0.92 | $0.92 (unclear, kept) | $0.24 if a bigger test says switch |

The biggest single cost, **card content, should stay on Astra**. The two next-biggest chances to save, **quick checks**
and the **plan skeleton**, are both "unclear" and are worth a bigger test. Kai chat on Haiku would cut its cost by 95 %,
but it also needs a bigger test first.

### What this eval does not show

- **One judge for most parts.** The second judge is missing on every judged part except card content, quick checks and
  part of the plan skeleton (no Anthropic credit). The GPT judge is a newer Astra, so on Astra → Sol parts it might
  like Astra's style. Where both judges ran, they agreed on 66 % of card-content items and 39 % of quick-check items.
- **Small samples** on plan skeleton (4 learners), change the plan (1 request), onboarding (6 learners), Kai chat (14
  moments) and word pack (2 languages).
- **Two seeded checkers ran 2 times, not 3** (note check, language check): the third run hit the credit limit and was
  not counted.
- English is the learned language in almost every input; Spanish only once.

### Eval spend

**$15.33** at list prices (runs about $13.70, judges about $1.60). The estimate was about $50; the calls were shorter
than planned.

## 3. Raw numbers

Made by `npx tsx scripts/model-tiers-eval.ts report` (the run files are in `apps/server/tmp/model-tiers/`, not in git). "Items" are judge verdicts, counted for both judges. Hard errors: by code; by the judges. "$ per call-set" is one run of the part (one call for most parts). Seeded parts: card, gap, level, deck-fit and Make a sentence ran 3 times per arm; note check and language check 2 times.

| Part | Today → lower | Quality: top wins / ties / low wins (items) | Net for top, 90 % range | Noise (top vs top) net | Judge scores top / low | Hard errors top / low (code; judges) | Failed or backup top / low | $ per call-set top / low | s per call top / low | Judges agree | Net by judge: GPT-6.3 Astra / Fable 5.1 (items) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| card_content | gpt-6.2-astra → gpt-6.2-sol | 108 / 90 / 42 | 28% (17% to 38%) | -2% (-13% to 8%) | 4.50 / 4.17 | 2 / 2; 18 / 31 | 0 / 0 | $0.048 / $0.012 | 13.6 / 13.3 | 66% of 180 | 33% (120) / 23% (120) |
| quick_checks | gpt-6.2-astra → gpt-6.2-sol | 91 / 78 / 71 | 8% (-8% to 25%) | -9% (-25% to 7%) | 3.75 / 3.79 | 0 / 0; 50 / 43 | 0 / 0 | $0.038 / $0.010 | 14.3 / 12.5 | 39% of 180 | 28% (120) / -12% (120) |
| plan_skeleton | gpt-6.2-astra → gpt-6.2-sol | 19 / 2 / 19 | 0% (-25% to 25%) | -12% (-62% to 25%) | 3.50 / 3.40 | 10 / 10; 14 / 15 | 0 / 0 | $0.140 / $0.036 | 13.4 / 12.2 | 50% of 8 | -3% (32) / 13% (8) |
| plan_texts | gpt-6.2-astra → gpt-6.2-sol | 1 / 0 / 5 | -67% (-100% to 0%) | 100% (100% to 100%) | 3.83 / 4.50 | 0 / 0; 3 / 1 | 0 / 0 | $0.010 / $0.0024 | 4.6 / 4.5 | - of 0 | -67% (6) / none |
| plan_sentence | gpt-6.2-astra → gpt-6.2-sol | 5 / 2 / 5 | 0% (-42% to 42%) | 33% (0% to 67%) | 4.00 / 4.00 | 0 / 0; 0 / 0 | 0 / 0 | $0.0041 / $0.0011 | 2.8 / 2.0 | - of 0 | 0% (12) / none |
| make_deck | gpt-6.2-astra → gpt-6.2-sol | 41 / 5 / 40 | 1% (-3% to 6%) | 2% (-4% to 10%) | 4.33 / 4.50 | 0 / 0; 2 / 2 | 0 / 0 | $0.042 / $0.010 | 11.7 / 11.3 | - of 0 | 1% (86) / none |
| change_plan | gpt-6.2-astra → gpt-6.2-sol | 0 / 0 / 2 | -100% (-100% to -100%) | -100% (-100% to -100%) | 2.50 / 3.50 | 0 / 0; 5 / 3 | 0 / 0 | $0.226 / $0.038 | 16.9 / 15.4 | - of 0 | -100% (2) / none |
| word_pack | gpt-6.2-astra → gpt-6.2-sol | 6 / 2 / 4 | 17% (-17% to 67%) | -50% (-100% to 0%) | 3.25 / 3.75 | 4 / 4; 9 / 7 | 0 / 0 | $0.015 / $0.0038 | 13.2 / 9.0 | - of 0 | 17% (12) / none |
| word_info | gpt-6.2-astra → gpt-6.2-sol | 5 / 45 / 0 | 10% (3% to 20%) | 0% (0% to 0%) | 4.25 / 3.75 | 0 / 0; 6 / 9 | 0 / 0 | $0.017 / $0.0044 | 5.9 / 5.6 | - of 0 | 10% (50) / none |
| onboarding_kai | claude-fable-5-2 → claude-opus-5-5 | 6 / 1 / 5 | 8% (-33% to 50%) | -17% (-67% to 50%) | 4.00 / 3.00 | 0 / 0; 3 / 6 | 0 / 0 | $0.027 / $0.014 | 3.3 / 3.7 | - of 0 | 8% (12) / none |
| plan_decks | claude-fable-5-2 → claude-opus-5-5 | 0 / 6 / 0 | 0% (0% to 0%) | 0% (0% to 0%) | 3.00 / 3.00 | 0 / 0; 1 / 1 | 0 / 0 | $0.0066 / $0.0034 | 1.3 / 1.5 | - of 0 | 0% (6) / none |
| script_translation | claude-fable-5-2 → claude-opus-5-5 | 8 / 0 / 4 | 33% (-50% to 100%) | 17% (-67% to 100%) | 4.50 / 4.25 | 0 / 0; 1 / 1 | 0 / 0 | $0.122 / $0.060 | 20.1 / 18.9 | - of 0 | 33% (12) / none |
| kai_chat | claude-sonnet-5-5 → claude-haiku-5-5 | 16 / 0 / 12 | 14% (-14% to 50%) | -36% (-71% to 7%) | 3.00 / 2.25 | 0 / 1; 24 / 23 | 0 / 0 | $0.013 / $0.0006 | 3.0 / 1.9 | - of 0 | 14% (28) / none |
| ask_word | claude-sonnet-5-5 → claude-haiku-5-5 | 4 / 0 / 8 | -33% (-83% to 17%) | -17% (-67% to 50%) | 3.00 / 3.50 | 0 / 0; 9 / 8 | 0 / 0 | $0.0024 / $0.0005 | 2.2 / 4.9 | - of 0 | -33% (12) / none |

| Seeded part | Today → lower | Bad items caught top / low | Good items wrongly flagged top / low | Inputs that changed between run 1 and 2 top / low | Failed top / low | $ per call-set top / low | s per call top / low |
|---|---|---|---|---|---|---|---|
| card_check | claude-fable-5-2 → claude-opus-5-5 | 66/66 (100%) / 66/66 (100%) | 0/120 / 3/120 | 0/6 / 0/6 | 0 / 0 | $0.020 / $0.010 | 2.7 / 2.9 |
| gap_level | claude-fable-5-2 → claude-opus-5-5 | 45/45 (100%) / 45/45 (100%) | 0/45 / 0/45 | 0/3 / 0/3 | 0 / 0 | $0.027 / $0.019 | 4.6 / 7.0 |
| level_check | claude-fable-5-2 → claude-opus-5-5 | 45/45 (100%) / 45/45 (100%) | 0/165 / 4/165 | 0/7 / 1/7 | 0 / 0 | $0.021 / $0.011 | 1.8 / 2.3 |
| deck_fit | claude-fable-5-2 → claude-opus-5-5 | 27/27 (100%) / 23/27 (85%) | 3/45 / 1/43 | 0/9 / 2/7 | 0 / 2 | $0.060 / $0.033 | 4.5 / 6.2 |
| use_it | claude-sonnet-5-5 → claude-haiku-5-5 | 30/30 (100%) / 28/30 (93%) | 0/18 / 0/18 | 0/16 / 1/16 | 0 / 0 | $0.0043 / $0.0003 | 2.4 / 2.6 |
| note_check | claude-sonnet-5-5 → claude-haiku-5-5 | 40/40 (100%) / 40/40 (100%) | 4/40 / 5/40 | 0/40 / 1/40 | 0 / 0 | $0.0031 / $0.0002 | 1.5 / 2.0 |
| language_check | claude-sonnet-5-5 → claude-haiku-5-5 | 10/12 (83%) / 12/12 (100%) | 0/28 / 0/28 | 0/20 / 0/20 | 0 / 0 | $0.0011 / $0.0001 | 1.3 / 1.2 |

Eval spend (runs + judges, list prices): $15.33.

## 4. The judge prompt (verbatim)

System (both judges):

> You are an expert language teacher, translator and editor. You review content that a vocabulary app shows to
> language learners. Two systems made answers for the same input; you see them as A and B in random order and do not
> know which system made which. Judge what matters to the learner: first correctness (meaning, translation, grammar,
> facts, level fit, the task's rules), then usefulness and naturalness. Longer is not better. When the difference would
> not matter to a learner, say "tie". Be strict and fair.

User message (one or more inputs per call; `{task}` is the part's task line from `PARTS` in the script):

> The task the systems were given: {task}
>
> \### Input {id}: {about}
> Answer A:
> \- [item id] item text
> Answer B:
> \- [item id] item text
>
> For each item (the [id] in brackets, across all inputs) say which answer is better for the learner: "A", "B" or
> "tie", with a why of at most 10 words. Then the overall winner, a score from 1 to 5 for each whole answer (5 = a
> learner could use it as it is, with no mistake), and the hard errors of each answer: a wrong meaning or translation,
> a grammar mistake, a false fact, a wrong level, a broken rule of the task, the wrong language. An empty list when
> there is none. Answer with JSON only.

The answer is forced into a JSON schema (`items[{id, winner, why}]`, `overall`, `scoreA`, `scoreB`, `errorsA`,
`errorsB`). Claude judge: Messages API, `effort: low`, `max_tokens` 16000. GPT judge: Responses API, `reasoning.effort:
low`, `max_output_tokens` 32000, strict schema.
