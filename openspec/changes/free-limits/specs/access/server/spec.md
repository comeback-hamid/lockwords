## ADDED Requirements

### Requirement: The learner's access
`GET /v1/access` SHALL answer `200` with `plan` (`free`, `trial` or `pro`), `limited`, `limits` (`practiceMinutesPerDay`, a number or null, and `widget`), `usedMinutesToday` and `trialAvailable`. The plan comes from the learner's test flag first, then RevenueCat's `pro` entitlement, else `free`. Without a valid token the answer is `401`.

#### Scenario: A free learner in test mode
- **WHEN** `FREE_LIMITS` is `test`, the learner's test flag is `free`, and the app says it is iOS
- **THEN** the answer is `plan: free`, `limited: true`, `practiceMinutesPerDay: 4`, `widget: false`

#### Scenario: Pro
- **WHEN** the learner's test flag is `pro`, or RevenueCat's `pro` entitlement is active
- **THEN** `limited` is false, `practiceMinutesPerDay` is null and `widget` is true

#### Scenario: Trial
- **WHEN** the learner is in RevenueCat's free week
- **THEN** `plan` is `trial` and `limited` is false

### Requirement: The limits switch
The server SHALL limit nobody when `FREE_LIMITS` is `off` (the default), only learners flagged `free` when it is `test`, and every learner who is not trial or Pro when it is `on`. It SHALL limit only the platforms in `FREE_LIMITS_PLATFORMS` (default `ios`). The free minutes come from `FREE_PRACTICE_MINUTES` (default 4).

#### Scenario: Off
- **WHEN** `FREE_LIMITS` is `off`
- **THEN** every learner gets `limited: false`

#### Scenario: Test mode, no flag
- **WHEN** `FREE_LIMITS` is `test` and the learner has no test flag
- **THEN** `limited` is false

#### Scenario: Not a listed platform
- **WHEN** `FREE_LIMITS` is `on` and the app says it is Android or web
- **THEN** `limited` is false

#### Scenario: A new number
- **WHEN** `FREE_PRACTICE_MINUTES` is 6
- **THEN** a limited learner gets `practiceMinutesPerDay: 6` with no app update

### Requirement: The test flag
A script SHALL set a learner's test flag to `free`, `pro` or nothing. Delete account SHALL remove the learner's access row.

#### Scenario: Set a flag
- **WHEN** `npm run access:set -- <userId> pro` runs
- **THEN** that learner's next `GET /v1/access` says `pro`

### Requirement: Session minutes of the day
`POST /v1/review/practice-session` with `minutes` (2, 3 or 4) and `first` SHALL add the minutes to the review day's session minutes and answer `allowed`, `usedMinutes` and `leftMinutes`. The day's first session is always allowed. A limited learner's other session is allowed only when used plus minutes is at most the free minutes. Nothing is added when it is not allowed.

#### Scenario: 2 then 2
- **WHEN** a limited learner sends a first session of 2 and then a session of 2
- **THEN** both are allowed and `leftMinutes` is 0

#### Scenario: 3 then 2
- **WHEN** a limited learner sends a first session of 3 and then a session of 2
- **THEN** the second answer is `allowed: false` and `usedMinutes` stays 3

#### Scenario: Pro has no limit
- **WHEN** a Pro learner sends sessions of 4, 4 and 4
- **THEN** all are allowed and `leftMinutes` is null

#### Scenario: A new review day
- **WHEN** the review day changes at 04:00
- **THEN** the session minutes start again at 0

### Requirement: The summary has the session minutes
`GET /v1/review/summary` SHALL add an optional `sessionMinutes`, the review day's session minutes. Old apps ignore it.

#### Scenario: After a reinstall
- **WHEN** a learner used 4 session minutes today and reinstalls the app
- **THEN** the summary says `sessionMinutes: 4`

### Requirement: The widget plan for a limited learner
When the app asks with `?locked=ok` and the learner is limited, `GET /v1/widget/plan` SHALL answer `{ slots: [], endsAt, locked: true }` and count no looks. Without `?locked=ok` the answer is as today, so old apps keep their words.

#### Scenario: New app, free learner
- **WHEN** a limited learner's new app asks for the plan with `?locked=ok`
- **THEN** `locked` is true and `slots` is empty

#### Scenario: Old app
- **WHEN** an old app asks for the plan with no `?locked=ok`
- **THEN** the plan has the learner's hard words as today

#### Scenario: Pro
- **WHEN** a Pro learner asks with `?locked=ok`
- **THEN** the plan has the hard words and no `locked`
