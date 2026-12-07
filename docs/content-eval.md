# Content eval: which model makes the best word content

Asked by Hamid on 2026-12-07. It runs **apart from the app**: no database, no server, nothing in the app changes.
The script is `apps/server/scripts/content-eval.mjs` (plain Node 22, no packages).

## What it tests
For each **language × level**, the same brief goes to every contestant:
- a **skeleton**: 8 decks for the learner's next weeks;
- a **sample deck** of 20 items on a fixed topic, with a target **mix** of words, collocations, phrases and idioms.

| Level | Words | Collocations | Phrases | Idioms | Topic |
|---|---|---|---|---|---|
| A0–A1 | 14 | 2 | 4 | 0 | Shopping and food |
| A2 | 12 | 4 | 4 | 0 | My day and my home |
| B1 | 9 | 5 | 5 | 1 | Travel and solving problems |
| B2 | 7 | 6 | 5 | 2 | Work and meetings |
| C1 | 5 | 7 | 6 | 2 | Opinions and discussions |
| C2 | 4 | 8 | 6 | 2 | News, society and ideas |

Languages: English, Persian, Spanish, Arabic, German (Hamid, 2026-12-07). The learner's own language is Persian,
except for Persian and Arabic, where it is English.

**Contestants** = model × recipe. Models: Claude Fable 5.2, Claude Sonnet 5.5, OpenAI gpt-6.2-astra, Gemini 4 Carbon, Grok 4.7.
Recipe A = one call does everything. Recipe B = first pick the items, then write the cards.

## How it scores
1. **Code checks** (free): every field filled, 20 items, 8 decks, no repeats, the item is in its example, the example has
   at most 14 words, the right script for each field, the mix compared with the target, and for English the frequency
   floor from `src/plan/data/en-ranks.txt` (the same floor as the level check).
2. **Judges** from three companies (Claude Fable, OpenAI astra, Gemini Carbon). **A judge never scores its own company's deck.**
   Each item gets 1 to 5 on level, usefulness, naturalness, correctness, example and translation. Writers and judges read
   the same rules, with good and bad examples (the bad A1 card "la cesta de la compra", bad C2 words like "perspicacious").
3. **Ranking**: each judge also ranks all the decks of a cell that its company did not write, from best to worst, blind
   (the decks are shuffled and named by letters). Rank points = 100 for first, 0 for last.
4. **Final score** = 60% rank points + 40% item points (item score 1 → 0, 5 → 100). The ranking weighs more because item
   scores bunch near 5: every model writes usable cards, and the ranking shows which deck an expert would pick.
5. **Planted mistakes**: per cell, one copy of a real deck with 2 swapped meanings, 2 swapped translations and 2 items
   from the far end of the level scale. Each judge's catch rate shows how careful it is.

## Run it
```bash
cd apps/server
set -a; . ~/.config/ai-keys/keys.env; set +a      # ANTHROPIC_, OPENAI_, GEMINI_, XAI_API_KEY
node scripts/content-eval.mjs run --langs es --levels a1,c2      # any subset; no flags = everything; --skip google leaves a company out
node scripts/content-eval.mjs report                              # tmp/content-eval/report.html and results.csv
```
Every model answer is saved in `tmp/content-eval/cache/`, so a stopped run goes on where it stopped and `report` costs nothing.
Prices in the script are list prices, so the cost it prints is close but not exact.

## Results
### Round 1 (2026-12-07): 5 languages × 6 levels × 10 contestants = 300 decks, about $100
- **Winner: OpenAI gpt-6.2-astra, recipe A** (final 91 of 100). First in English, Spanish, Persian and German.
- **Second: Claude Fable 5.2, recipe B** (82). Best on Arabic (87, astra · B 86).
- Then Gemini 4 Carbon (66–69), Claude Sonnet 5.5 (58–61, the app's card writer today), Grok 4.7 (50).
- All three judges rank astra first among the decks they may judge, and all three caught 180 of 180 planted mistakes.
- With these rules no model wrote a heavy A1 item like "la cesta de la compra".

Full table, the recipe and what it means for the app: `docs/content-recipe.md`. The report (`tmp/content-eval/report.html`)
is not in git; run `report` to make it again from the cache. Moving the winners into the app is a separate change, with Hamid's yes.
