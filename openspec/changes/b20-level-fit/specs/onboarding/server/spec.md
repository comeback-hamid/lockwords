## ADDED Requirements

### Requirement: Plan level from the pick and the word test
The server SHALL find the learner's plan level with one rule. Pick = the self-rating (Brand new A0, Beginner A1, Some basics A2, Intermediate B1, Advanced B2). Test = the word test's CEFR level. Two or more levels apart: the pick moved one level toward the test. One level apart or the same: the pick. Advanced with a test of C1 or C2: C1. No test or a test the server cannot read: the pick. Brand new: A0.

#### Scenario: Pick far above the test
- **WHEN** the learner picked Advanced (B2) and the word test says A2
- **THEN** the plan level is B1

#### Scenario: Pick far below the test
- **WHEN** the learner picked Beginner (A1) and the word test says B2
- **THEN** the plan level is A2

#### Scenario: Three levels apart
- **WHEN** the learner picked Beginner (A1) and the word test says C1
- **THEN** the plan level is A2 (one level, never more)

#### Scenario: One level apart keeps the pick
- **WHEN** the learner picked Intermediate (B1) and the word test says A2 or B2
- **THEN** the plan level is B1

#### Scenario: Same level
- **WHEN** the learner picked Some basics (A2) and the word test says A2
- **THEN** the plan level is A2

#### Scenario: Advanced and a test above B2
- **WHEN** the learner picked Advanced and the word test says C1
- **THEN** the plan level is C1
- **AND WHEN** the word test says C2
- **THEN** the plan level is C1

#### Scenario: No test
- **WHEN** the learner picked Some basics and the profile has no test level
- **THEN** the plan level is A2

#### Scenario: Brand new
- **WHEN** the learner picked Brand new
- **THEN** the plan level is A0, whatever the profile holds

### Requirement: One plan level everywhere on the server
Every server part that needs the learner's level SHALL use the plan level from the rule above: the plan and its journey, the level check, the deck-fit check, quick checks, card content, the next-10-cards swap, the practice language, and Kai's voice in every chat. The profile still saves the test's level as it came.

#### Scenario: Kai talks at the plan level
- **WHEN** a learner picked Advanced and the test said A2, so the plan level is B1
- **THEN** Kai's chat and the day's opener are written for B1, not A2

#### Scenario: The saved test level does not change
- **WHEN** the profile is saved with a test level of A2
- **THEN** the profile row keeps A2 as the test level, and the plan level is worked out when it is needed

### Requirement: The plan level in the estimate and profile answers
The estimate answer SHALL carry an optional `planLevel` when the request names the learner's pick (`level`). The profile answer SHALL carry an optional `planLevel`. Both are optional fields, so old apps keep working.

#### Scenario: Estimate with the pick
- **WHEN** the app asks for the estimate with `level: advanced` and the test comes out A2
- **THEN** the answer has `cefr: "A2"` and `planLevel: "B1"`

#### Scenario: Estimate from an old app
- **WHEN** an old app asks for the estimate without `level`
- **THEN** the answer is the same as today and has no `planLevel`

#### Scenario: Profile answer
- **WHEN** the app reads the profile of a learner who picked Beginner and tested B2
- **THEN** the answer has `cefr: "B2"` and `planLevel: "A2"`
