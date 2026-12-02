# Spec Delta

## Purpose
How we know an AI task still gives good answers after a prompt, a model or a rule changes.

## ADDED Requirements

### Requirement: Each main AI task has an eval set
The tasks `make_deck`, `use_it_feedback` and `kai_reply` SHALL each have at least 10 cases in `apps/server/evals/<task>/cases.json`: an input and the rules its answer must meet. At least two cases per task SHALL use a learner who does not write English.

#### Scenario: Cases exist
- **WHEN** the eval runner starts
- **THEN** it finds 10 or more valid cases for each of the three tasks and refuses to run a task with fewer

### Requirement: Answers are checked by plain rules
A case passes only if the answer meets every rule of that case, for example: valid shape, word count, the right language, no `*asterisks*`, a translation on every card, a score in range. The runner SHALL print each failed rule with its case.

#### Scenario: A deck with a missing translation
- **WHEN** a deck answer has a card with no translation
- **THEN** that case fails and the table names the rule `translation on every card`

### Requirement: A drop in quality fails the run
`npm run evals` SHALL compare each task's pass rate with `evals/baseline.json` and exit with an error when any task is lower. It SHALL save the results to `apps/server/evals/results/<date>.md`. Raising the baseline needs a change in the PR.

#### Scenario: A worse prompt
- **WHEN** a prompt change drops `make_deck` from 10 of 10 to 8 of 10
- **THEN** the command exits with an error and names the task and both rates

### Requirement: The runner is tested without a model
`npm run evals -- --fixture` SHALL run every case against the stand-in model and make no network call, so CI can test the runner.

#### Scenario: CI
- **WHEN** CI runs the fixture mode
- **THEN** it finishes with no key set and no network call
