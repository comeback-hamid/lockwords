## Why
Hamid, 2026-12-05, after testers used V2: an advanced tester got very basic words ("think") in their plan, another tester was happy. `docs/v2/round-3.md` part A is the rule. The cause: the word test's level always won over the self-rating. The tester said "Advanced", left page B of the word test empty, the test said A1, and the plan was the A1 → A2 template.

## What Changes
- **The level of the plan:** a word test two or more levels below the self-rating is a slip; the self-rating is used. One level below is believed.
- **A level check on every deck before the learner sees it:** frequency ranks for English single words, and a judge model for decks a model wrote for this learner. A too-easy word is swapped for a spare word, or a harder word from the judge.
- **A new step in "Making your plan":** "Checking the words fit your level" (`level`), sent only to apps that ask (`?with=level`), so the builds that are out keep working.
- **An eval script** (`scripts/level-eval.ts`): plans for test learners A1 to C2, judged for level fit, with a short report. The 9 English templates were scored and their weak decks made again.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `decks/server`: new: the words of a plan fit the learner's level.

## Impact
- Server: `src/plan/level.ts`, `src/plan/data/en-ranks.txt` (8,000 English word forms, CC BY-SA), `levelCode` in `src/plan/template.ts`, `checkSkeleton` (`english`), `make.ts` (step `level`), `PLAN_STEPS`, the plan status route, a Kai plan change (`src/kai/plan-change.ts`, `src/llm/change-plan.ts`), `scripts/level-eval.ts`, the 9 template files.
- App: one step line in `PlanSteps`, the step list in the onboarding chat, `?with=level` in the two plan calls, one text key in 20 languages.
- No table change.
