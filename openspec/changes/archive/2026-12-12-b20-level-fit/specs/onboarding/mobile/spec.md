## ADDED Requirements

### Requirement: O7 says where the plan starts
The estimate page SHALL keep the test's number and its pill "About level X". When the server's `planLevel` is not the test's level, one caption line under the pill SHALL say "Your plan starts at {level}, between the level you picked and this test." The app sends the learner's pick with the estimate request. The app never works out the plan level itself.

#### Scenario: Plan level differs
- **WHEN** the learner picked Advanced and the estimate answer has `cefr: "A2"` and `planLevel: "B1"`
- **THEN** the page shows "About level A2" and under it "Your plan starts at B1, between the level you picked and this test."

#### Scenario: Plan level is the test level
- **WHEN** the answer has the same `planLevel` as `cefr`, or no `planLevel`
- **THEN** the page shows no extra line

#### Scenario: Loading, error, starting fresh, guessing
- **WHEN** the estimate is loading, failed, is "starting fresh", or asks "Were you guessing?"
- **THEN** those states look as today and show no extra line

### Requirement: Profile shows the plan level
The Profile page SHALL show the plan level (`planLevel`) as the learner's level. With no `planLevel` in the answer (an older server) it SHALL show the test level as today, then the pick.

#### Scenario: Picked Beginner, tested B2
- **WHEN** the profile answer has `cefr: "B2"` and `planLevel: "A2"`
- **THEN** Profile shows A2

#### Scenario: Older server
- **WHEN** the profile answer has no `planLevel`
- **THEN** Profile shows the test level, as today
