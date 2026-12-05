## ADDED Requirements

### Requirement: The plan is made for the right level
The server SHALL make a plan for the word test's level, unless that level is two or more levels below the learner's self-rating; then it SHALL use the self-rating.

#### Scenario: A slip in the word test
- **WHEN** a learner says "Advanced" and the word test says A1
- **THEN** the plan is made for B2, not A1

### Requirement: Every deck is checked against the level
Before a learner sees a deck, the server SHALL check its words against the learner's level: for English, a single word among the most common words for that level is too easy; a judge model SHALL read the decks a model wrote for this learner. A too-easy word SHALL be swapped for a spare that fits, or a harder word from the judge. A slow or failed judge SHALL NOT stop the plan.

#### Scenario: A word that is too common
- **WHEN** a deck of a B2 learner's plan has "think"
- **THEN** the learner never sees "think": the deck's first spare that fits takes its place

#### Scenario: The tailored first deck
- **WHEN** the plan's first deck was written by the model for this learner
- **THEN** the judge reads it while "Making your plan" shows "Checking the words fit your level", and the items it finds too easy are replaced

#### Scenario: App builds from before round 3
- **WHEN** an app asks `GET /v1/plan/status` without `?with=level`
- **THEN** the steps are the five steps it knows
