## ADDED Requirements

### Requirement: An early draft of the plan
`POST /v1/plan/draft` SHALL answer `202` at once and start a background job that makes the plan's skeleton from the saved profile alone, with no chat answers. The draft SHALL be kept on the learner's `plans` row with the key of the profile fields it was made from, and SHALL NOT create decks or a plan status. A second call SHALL start nothing while a draft of the same profile is being made or ready.

#### Scenario: The draft is made
- **WHEN** a learner with a saved profile posts `/v1/plan/draft`
- **THEN** the answer is `202`, a draft is saved, and `GET /v1/plan/status` still answers `404`

#### Scenario: No profile
- **WHEN** a learner with no profile posts `/v1/plan/draft`
- **THEN** the answer is `409`

#### Scenario: Asked twice
- **WHEN** the learner posts `/v1/plan/draft` again with the same profile
- **THEN** no second skeleton call is made

#### Scenario: The profile changed
- **WHEN** the learner changes the level or goal and posts `/v1/plan/draft` again
- **THEN** a new draft is made

### Requirement: The plan is made from the draft
When there is no template, making the plan SHALL use a fresh draft as its base and tailor it with the chat answers (deck 1 and the order) in place of the skeleton call. A draft still being made SHALL be waited for, up to about 90 seconds. A failed draft, a draft of another profile, or a wait that ends SHALL make the plan as before. The level check SHALL judge the first three decks. The steps SHALL stay `pick`, `tailor`, `check`, `level`, `first_deck`, `pictures`.

#### Scenario: A fresh draft
- **WHEN** the plan is made and a fresh draft is there
- **THEN** no skeleton call is made, one tailoring call is made with the chat answers, and the tailored first deck comes first

#### Scenario: The draft is still being made
- **WHEN** the plan is made while the draft is being made
- **THEN** the plan waits for it and uses it

#### Scenario: The draft cannot be used
- **WHEN** the draft failed or was made from another profile
- **THEN** the skeleton is made as before
