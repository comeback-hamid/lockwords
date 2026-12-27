## ADDED Requirements

### Requirement: Curated exam decks
For a learner of English whose goal is an exam with a curated set, the plan's theme decks SHALL come from that set, for the learner's level step. No model SHALL write or choose their words.

#### Scenario: Two learners, one exam
- **WHEN** two B1 learners both choose IELTS
- **THEN** their plans have the same IELTS decks, in the same order

#### Scenario: The share
- **WHEN** a B2 learner who chose TOEFL gets a plan of 40 decks
- **THEN** 16 decks are TOEFL decks and 24 are generic

#### Scenario: A word they already have
- **WHEN** a word of an exam deck is in another deck of the learner, or is too easy for their level
- **THEN** the deck's next spare takes its place

#### Scenario: A beginner
- **WHEN** an A0 or A1 learner chooses IELTS
- **THEN** the plan has no curated exam deck

#### Scenario: An exam with no set yet
- **WHEN** a learner chooses GRE
- **THEN** the plan is made as before this change

### Requirement: Every exam word has a source
Each item of a curated set SHALL name its source (a list with an open licence, or our own work) and its level. A set with an item that has no source SHALL fail the tests.

#### Scenario: Missing source
- **WHEN** an item is added with no source
- **THEN** the test of the set files fails and names the item
