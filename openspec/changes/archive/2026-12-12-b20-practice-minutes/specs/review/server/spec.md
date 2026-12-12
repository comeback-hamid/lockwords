## ADDED Requirements

### Requirement: Practice time of the day
`POST /v1/review/practice-time` with `{ seconds }` SHALL keep the learner's active practice seconds for today's review day (by `X-Time-Zone`). The number never goes down: the server keeps the larger of what it has and what was sent. A rise larger than the real time since the last send (or since the day's first swipe or answer) plus 60 seconds SHALL be cut to that. The answer SHALL be `{ day, seconds, goalSeconds, goalReached, streakDays }`.

#### Scenario: Time goes up
- **WHEN** the app sends 90, then 150 seconds on the same review day
- **THEN** the server keeps 150

#### Scenario: An older number comes late
- **WHEN** the app sends 150, then a late send of 90 arrives
- **THEN** the server keeps 150 and answers 150

#### Scenario: A number that cannot be true
- **WHEN** the first send of the day says 600 seconds, 10 seconds after the day's first swipe
- **THEN** the server keeps at most 70 seconds

#### Scenario: Not a number of seconds
- **WHEN** `seconds` is missing, below 0, not a whole number, or above 86400
- **THEN** the server answers 400 `bad_request`

### Requirement: The goal is reached once a day
The day's goal SHALL be reached when today's kept seconds are at least the learner's daily minutes × 60. The server SHALL keep when it was reached. A reached day stays reached, also after the goal is changed or a swipe is undone.

#### Scenario: Four minutes
- **WHEN** a learner with 4 minutes sends 240 seconds
- **THEN** the answer has `goalReached: true` and `goalSeconds: 240`

#### Scenario: Not yet
- **WHEN** a learner with 4 minutes sends 239 seconds
- **THEN** the answer has `goalReached: false`

#### Scenario: Goal raised later the same day
- **WHEN** a learner reached a 2-minute goal, then changes to 4 minutes
- **THEN** today stays reached

### Requirement: Streak counts goal days
`streakDays` (in the summary, in the practice-time answer, and in Kai's streak opener) SHALL count review days in a row, ending today or yesterday, on which the goal was reached. A review day with no practice time sent at all (an app from before this change, or any day before it) SHALL count when it has at least one swipe, as before.

#### Scenario: Practice without the goal
- **WHEN** the new app practiced 2 of 4 minutes today, and the goal was reached the 5 days before
- **THEN** `streakDays` is 5

#### Scenario: Goal reached today
- **WHEN** the goal is reached today after those 5 days
- **THEN** `streakDays` is 6

#### Scenario: An old app
- **WHEN** an app from before this change swipes one word today and sends no practice time
- **THEN** today counts, as before

#### Scenario: A streak from before the change
- **WHEN** a learner swiped every day for 10 days before updating, and reaches the goal today with the new app
- **THEN** `streakDays` is 11

### Requirement: The summary has the goal
`GET /v1/review/summary` SHALL add `goalMinutes` (the learner's daily minutes), `practiceSeconds` (today's kept seconds, 0 when none) and `goalReached` (today). The fields SHALL be optional in the schema, so older apps read the summary as before.

#### Scenario: Halfway
- **WHEN** a learner with 4 minutes practiced 120 seconds today
- **THEN** the summary has `goalMinutes: 4`, `practiceSeconds: 120`, `goalReached: false`

### Requirement: New words while time is left, with a safe cap
The order of items SHALL stay the server's: due words first, then new words, with practice mixed in. The minutes SHALL NOT change the new-word numbers: today's first answer holds at most the learner's `wordsPerDay` new words (10 by default), each next round at most 5, and a day has at most 20 new words, or 2 × `wordsPerDay` if that is more. The extra-round rule after practice runs out stays as it is.

#### Scenario: A learner with 2 minutes
- **WHEN** a new learner with 2 minutes a day and nothing due opens practice
- **THEN** the first answer has the same new words as for a learner with 4 minutes

#### Scenario: The cap
- **WHEN** a learner with default words a day started 20 new words today and asks for the next round
- **THEN** the round has practice only, while there is practice left
