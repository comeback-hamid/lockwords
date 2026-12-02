## Why
V2 gives each learner a plan for their next 1,000 words (`docs/product.md` 3 and 7.7). The plan starts from a ready **template**. Hamid's rule 5: every template is written by the strongest model and judged by two more before it is used. This change is stream A of V2 (`docs/v2/README.md`, epic "V2 · Wave 1 · A. Templates" in `docs/roadmap.md`).

## What Changes
- **A template agent, run as a script** (not a route): for one journey (learned language, from level, to level, focus) it writes a plan skeleton of about 40 decks. Each deck has a title, one line on the situation, 20 to 30 items (10 to 15 for A0 to A1) and 5 harder spare items.
- **The loop:** the strongest Claude model writes. Two judges score every deck (a second Claude call with a critical prompt, and the strongest OpenAI text model). A chief judge step decides what to fix. The writer fixes. This repeats until the template passes or 3 rounds are done. The judges' notes stay in the file (`judged`).
- **Code checks** for what code can check: the shape, the counts, 5 spares, no item twice in a template, the kinds allowed per level (no idioms at A0), the easy / at level / stretch mix. They run in the tests with fixtures, with no AI.
- **Nine English template files** in `apps/server/templates/`: `en-a0-a1`, `en-a1-a2`, `en-a2-b1`, `en-b1-b2`, `en-b2-c1`, `en-c1-c2`, `en-b1-b2-work`, `en-b2-c1-work`, `en-b1-b2-ielts`.
- A review writer, so Hamid can read every template: one page with each deck's name, its line and its words, and a CSV per template.

Out of scope: picking and tailoring a template for a learner (stream B1), meanings, examples, pictures and quick checks (B1), templates for other learned languages, any route or table.

## Capabilities
### New Capabilities
- `templates/server`: the template file, its code checks and the agent loop that makes it.
### Modified Capabilities
None.

## Impact
- Server: new folder `apps/server/src/templates/`, scripts `apps/server/scripts/templates-*.ts`, files `apps/server/templates/*.json`. No route, no table, no migration, no new package.
- `docs/v2/contract.md` section 2: `judged` gets two more fields (`rounds`, `passed`), and the A0 to A1 template is about 500 items, not 1,000.
- App: nothing. Analytics events: none. Figma: no frames.
- Easy mode: nothing. Other languages: nothing yet; the agent takes any learned language, but only English templates are made.
