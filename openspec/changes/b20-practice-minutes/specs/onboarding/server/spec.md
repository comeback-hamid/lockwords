## ADDED Requirements

### Requirement: Daily minutes in the profile
The profile SHALL keep the learner's daily practice goal in minutes, a minimum ("at least"): 2, 3 or 4. Saving the profile (`POST /v1/profile`) SHALL accept an optional `dailyMinutes`. `GET /v1/profile` SHALL return `dailyMinutes`. A learner with no saved minutes (every learner from before this change) SHALL read as 4.

#### Scenario: A new learner says yes to 4 minutes
- **WHEN** the app saves the profile with `dailyMinutes: 4`
- **THEN** `GET /v1/profile` returns `dailyMinutes: 4`

#### Scenario: A learner from before
- **WHEN** a learner who picked 15 words a day before this change reads the profile
- **THEN** `dailyMinutes` is 4 and `wordsPerDay` is still 15

#### Scenario: A value that is not allowed
- **WHEN** the app sends `dailyMinutes: 1`, `5` or `2.5`
- **THEN** the server answers 400 `bad_request` and nothing is saved

### Requirement: Change the daily minutes
`PUT /v1/profile/daily-minutes` with `{ dailyMinutes: 2 | 3 | 4 }` SHALL change the goal and answer with the whole profile. The new goal SHALL count from the next practice time the app sends. A day whose goal was already reached SHALL stay reached.

#### Scenario: Lower the goal
- **WHEN** a learner with 4 minutes changes to 2 minutes after 3 minutes of practice today
- **THEN** the answer has `dailyMinutes: 2`, and the next practice time the app sends marks today's goal as reached

#### Scenario: No profile yet
- **WHEN** a learner with no profile sends the change
- **THEN** the server answers 404 `no_profile`

### Requirement: Words a day stays for older apps
The server SHALL keep `wordsPerDay` in the profile, in `PUT /v1/profile/words-per-day` and in the plan, so app builds from before this change keep working. A learner who saves a profile with no `wordsPerDay` SHALL get 10.

#### Scenario: An old app changes words a day
- **WHEN** an app from before this change sends `PUT /v1/profile/words-per-day` with 20
- **THEN** the change is saved as before and `dailyMinutes` does not change

#### Scenario: A new app saves the profile
- **WHEN** the new app saves the profile with `dailyMinutes: 3` and no `wordsPerDay`
- **THEN** `wordsPerDay` is 10

### Requirement: Kai and the plan know the minutes
The onboarding Kai chat SHALL be told the learner's daily minutes in place of the words a day. The plan (`GET /v1/plan`) SHALL add `dailyMinutes`, so the plan box can show it.

#### Scenario: The plan box
- **WHEN** a learner who picked 2 minutes reads the plan
- **THEN** the plan has `dailyMinutes: 2` and still has `wordsPerDay`
