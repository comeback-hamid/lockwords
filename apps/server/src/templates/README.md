# Templates

A **template** is a ready plan skeleton for one journey, for example "English, B1 to B2, work": about 40 decks, each with a title, one line on the situation, 20 to 30 items and 5 harder spares. Names and word lists only. No meanings, no pictures. The shape is in `docs/v2/contract.md` section 2; the rules are in `docs/product.md` 7.7 and `docs/vocab-engine.md` Part 2.

The files live in `apps/server/templates/<id>.json`. They are made **once**, by a script, and kept in git. The server never makes a template for a learner; the plan code (stream B1) reads these files.

## Files here
| File | What |
|---|---|
| `shape.ts` | The Zod shape, the nine journeys (`JOURNEYS`), the sizes. |
| `checks.ts` | `checkTemplate`: everything code can check. No AI. |
| `prompts.ts` | Every prompt: the writer's rules, the judges' rules, the chief judge, the fix. |
| `agent.ts` | `makeTemplate`: the loop. The models come in from outside, so tests use fakes. |
| `models.ts` | The real model calls and the cost counter. Only the make script uses it. |
| `csv.ts`, `review.ts` | A template as one table (deck, item, kind, band), and as a page for people to read (every deck with its words). |
| `fixture.ts` | A made-up template that passes the checks, for tests. |

## The loop
1. **Write.** The strongest Claude model writes an outline (about 40 decks), then the decks, 10 at a time. Each call is told every item used so far.
2. **Check in code.** `checkTemplate`: shape, 36 to 44 decks, 20 to 30 items per deck (10 to 15 from A0), exactly 5 spares, no item twice in the template (case, punctuation and a leading "to / a / an / the" do not count), one title once, the kinds a level may have (A0: only words and phrases; A1: no idioms), the easy / at level / stretch mix, at most half single words from B1 up, at most 8 words per item.
3. **Judge.** Two judges read the whole template at the same time: a second Claude call with a strict examiner's prompt, and the strongest OpenAI text model. Each scores every deck (level fit, usefulness, correctness), lists issues (also duplicates across decks and offensive content) and gives one score from 0 to 100.
4. **Decide.** A chief judge call gets the code problems and both reports and writes the list of fixes, each `must` or `should`. It drops judge notes that are wrong.
5. **Pass?** Yes when the code checks find nothing, no fix is `must`, and the mean of the two scores is 85 or more.
6. **Fix.** If not, the writer rewrites only the decks that have fixes. Back to 2. Three rounds at most; after the third fix the template is judged once more so the file tells the truth.
7. If code problems are still there, the writer gets up to 3 more tries on those alone. A template that still fails is saved as `<id>.draft.json`, never under its real name.

The file keeps the result in `judged`: the two judge models, the mean score, the rounds, `passed`, and short notes (the chief judge's and each judge's summary).

**What code cannot check:** the frequency rank of a word (the repo has no full frequency list, only the word-test pages), whether an item is above the target level, usefulness, mistakes, offence. Those are the judges' work. The level rules of `docs/vocab-engine.md` 2.2 go into the writer's and the judges' prompts word for word (`writerRules`).

## Make a new template
From `apps/server`, with the keys in the environment (they are in `~/.config/lockwords/secrets.env`; never print or commit them):
```bash
set -a; . ~/.config/lockwords/secrets.env; set +a
npx tsx scripts/templates-make.ts en-b1-b2-work        # one of the nine (add --again to write over a file)
npx tsx scripts/templates-make.ts all                  # every one of the nine that has no file yet
npx tsx scripts/templates-make.ts es-a1-a2 Spanish     # a new journey: <code>-<from>-<to>[-work|-ielts] and the language's name
npx tsx scripts/templates-check.ts                     # the code checks on every file, no AI
npx tsx scripts/templates-review.ts ~/research/lockscreen-words/v2-templates   # for Hamid: all-templates.md, one page and one CSV per template
```
One template takes about COST_TIME and costs about COST_DOLLARS (see "Cost" below). The script prints the cost at the end.

For a journey that should stay (not a one-off):
1. Add it to `JOURNEYS` in `shape.ts`. A new focus also needs its text in `FOCUS` in `prompts.ts` and its name in `FOCUSES`.
2. Run the make script for it. Run the review script and read the page. Read `judged.notes`.
3. `npm test`: `test/unit/templates-files.test.ts` checks every file against `JOURNEYS`.
4. Tell the plan stream which learner gets it (`docs/v2/contract.md` section 2).

## Change the rules
- A rule code can check → `checks.ts` and a test in `test/unit/templates-checks.test.ts`, then `npx tsx scripts/templates-check.ts` on the files.
- A rule only a reader can check → `writerRules` in `prompts.ts`. The judges get the same text, so they judge by it at once.
- The models → `CLAUDE_MODEL`, `OPENAI_MODEL` and `PRICE` in `models.ts`. Read the names from the providers' own lists, not from memory.

## Cost
COST_TABLE
