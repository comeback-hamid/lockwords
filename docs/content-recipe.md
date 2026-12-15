# Content recipe: how we should make word content

From round 1 of the content eval (`docs/content-eval.md`), run on 2026-12-07.
**In the app since 2026-12-07 (#199, with Hamid's yes): the rules in `docs/product.md` 7.8, gpt-6.2-astra for all word content (also for Arabic, Hamid's choice).**

> **Changed 2026-12-14 (Hamid): a little harder.** The recipe below sends the mix of kinds "not as easy / at level / stretch". That stays true for the kinds, and the difficulty shares are back in a new form: **35 % at the level, 65 % a bit above, nothing easy** (since 2026-12-15; for one day 10 % easy, 40 %, 50 %), from A1 up, with "a bit above" defined per level and "never rare, long, bookish or expert" said with it (`docs/product.md` 7.8, `docs/vocab-engine.md` 2.2). What made the heavy A1 card ("la cesta de la compra") was a "stretch" with no meaning plus "replace any item they surely know"; the second is still gone. The check that the trap did not come back: `docs/v2/word-mix-2026-12-14.md`.

## The short answer
1. **Best writer: OpenAI `gpt-6.2-astra`, recipe A** (one call makes the plan and the 20 cards).
   It won 16 of 30 language × level cells, and 21 of 30 with recipe B counted too. It is first in 4 of 5 languages (all but Arabic).
2. **Best Claude model: `claude-fable-5-2`, recipe B** (first pick the items, then write the cards). It is second overall
   and the best on **Arabic** overall (87, just above astra · B at 86; first at Arabic A1 and A2).
3. **The app's card writer today, `claude-sonnet-5-5`, came 7th and 8th of the 10 contestants.** Its decks are not bad (item scores are
   close to the others) but the judges almost never pick it as the best deck.
4. **Grok 4.7 came last** in every language. It is also the slowest (about 60–100 seconds a call).
5. **The rules matter as much as the model.** With the rules below, no model wrote a heavy A1 item like
   "la cesta de la compra". The app's own prompt pushes toward such items (see "Why the app made a heavy A1 card").

## Results
Final = 60% rank (each judge ranks all decks of a cell, blind) + 40% item score. 0–100.

| Model · recipe | Final | Rank | Item score (1–5) | Cost per deck | Time per deck |
|---|---|---|---|---|---|
| **astra · A** | **91** | 88 | 4.76 | ~$0.06 | ~22 s |
| astra · B | 85 | 79 | 4.75 | ~$0.11 | ~51 s |
| **fable · B** | **82** | 73 | 4.81 | ~$0.26 | ~51 s |
| fable · A | 78 | 67 | 4.79 | ~$0.15 | ~26 s |
| carbon · B | 69 | 53 | 4.71 | ~$0.10 | ~45 s |
| carbon · A | 66 | 47 | 4.71 | ~$0.05 | ~22 s |
| sonnet · B | 61 | 41 | 4.72 | ~$0.10 | ~40 s |
| sonnet · A | 58 | 34 | 4.73 | ~$0.07 | ~28 s |
| grok · A | 50 | 23 | 4.67 | ~$0.01 | ~100 s |
| grok · B | 50 | 23 | 4.68 | ~$0.02 | ~116 s |

Cost and time are for one plan (8 decks) plus one 20-item deck, at list prices.

**Best per language** (final score): English, Spanish, Persian, German: astra · A (91–93). Arabic: fable · B (87), then astra · B (86).
**Best per level:** A1 astra · A (89), A2 fable · A (87), B1 astra · A (95), B2 astra · A (93), C1 astra · B (93), C2 astra · A (93).

### Can we trust it?
- **Every judge agrees on the order.** Claude Fable ranks astra first (84) and Gemini Carbon ranks it first too (82).
  OpenAI astra and Gemini Carbon both rank Fable as the best non-OpenAI model (73 and 67). A judge never ranks its own company.
- **The judges are careful.** Each cell had a copy of a real deck with 6 planted mistakes (swapped meanings, swapped
  translations, items far off the level). All three judges caught **180 of 180**.
- **Item scores are close** (4.67–4.81 of 5). So every model writes usable cards; the ranking shows which deck an expert
  would pick. The gaps are about taste and fit, not about wrong cards.
- **Limits:** one topic per level, one sample deck per cell, LLM judges only (no human teacher yet). The code check
  "item is in its example" gives false alarms for changed forms ("hago la compra", Persian verbs), the same for every model.

## The recipe (what to send the writer)
1. **The rules**, word for word from `RULES` in `apps/server/scripts/content-eval.mjs`: fit the level, daily-life
   language (no rare or showy words), the right mix of kinds, short correct examples. With one good and one bad example
   for the bottom (A1: "la compra", "hacer la compra", "¿Cuánto cuesta?" good; "la cesta de la compra" bad) and the top
   (C2: "weigh up the options", "on the face of it" good; "perspicacious" bad).
2. **The mix as counts**, not as "easy / at level / stretch":

| Level | Words | Collocations | Phrases | Idioms |
|---|---|---|---|---|
| A0–A1 | 14 | 2 | 4 | 0 |
| A2 | 12 | 4 | 4 | 0 |
| B1 | 9 | 5 | 5 | 1 |
| B2 | 7 | 6 | 5 | 2 |
| C1 | 5 | 7 | 6 | 2 |
| C2 | 4 | 8 | 6 | 2 |

3. **Each item has a kind** (word, collocation, phrase, idiom), so the app can check the mix in code.
4. **A judge after the writer** (already in the app as the level check) should be from **another company** than the writer.
   With astra writing, Claude Fable judges.

## Why the app made a heavy A1 card
The app's deck prompt (`apps/server/src/decks/band.ts`, `src/llm/make-deck.ts`) tells an A1 deck to add **"stretch items"
(rank about 1,000–1,500)** and, in the self-check, to **"replace any item a learner at this level surely knows already"**.
Together these push the model away from the simple, useful words toward longer, rarer ones like "la cesta de la compra".
The eval's rules ask for the opposite at A0–A2: short, very common words and survival phrases.

## What changing the app would mean (needs Hamid's yes)
- **Step 1, small and cheap:** use the rules and the mix table above in the app's deck and plan prompts. Keep the models.
- **Step 2:** write cards with `gpt-6.2-astra` (the server already has an OpenAI key for pictures and voice) and keep a
  Claude model as the fallback when OpenAI fails. Judge with Claude Fable. **Done; since 2026-12-08 the fallback is
  Claude Fable, never Sonnet (Hamid: the strongest models only).**
- **Option for a Claude-only app:** Claude Fable with recipe B. About 4× the cost per deck of astra · A, and about twice as slow.
- Before a switch: a small round 2 on the app's real prompts (the 9 V2 templates) to confirm the gain there.
