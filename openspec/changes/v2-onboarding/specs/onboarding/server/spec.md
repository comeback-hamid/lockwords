## ADDED Requirements

### Requirement: Kai's onboarding questions
`POST /v1/kai/onboarding` SHALL take the questions and answers so far and answer with Kai's next question, or with `done` and the answers Kai read (`occupation`, `targetDate`, `targetNote`, `firstWords`). Kai SHALL ask 2 to 4 questions and never ask for or talk about the learner's level. The route keeps nothing.

#### Scenario: The first question
- **WHEN** a learner with a saved profile posts no turns
- **THEN** Kai's first question comes back with `done: false`

#### Scenario: Enough answers
- **WHEN** four answers were given
- **THEN** the reply is `done`, whatever the model wrote

#### Scenario: A question's shape
- **WHEN** Kai asks a question
- **THEN** it is 1 to 3 short lines in the language being learned, each with its translation, and tap options come only as a list of 2 to 4

#### Scenario: A date in the past
- **WHEN** the model sends a date that is not a real day or is before today
- **THEN** the date is left out

#### Scenario: A goal with no date
- **WHEN** the goal is "Keep my brain active" and the model sends a date
- **THEN** the date is left out

#### Scenario: No profile
- **WHEN** the profile is not saved yet
- **THEN** the answer is `409 no_profile`

#### Scenario: The model fails
- **WHEN** the model's answer is wrong twice, or the call fails
- **THEN** the answer is `502 kai_unavailable`
