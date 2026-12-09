## ADDED Requirements

### Requirement: Rating prompt after a good round
The app SHALL ask for a rating only with the phone's own prompt (Apple's review prompt, Google's In-App Review), about 3 seconds after a round card came in the Review tab, and only after a round that went well. It SHALL NOT show a screen or question of its own before it.

#### Scenario: A good round on the third day
- **WHEN** a learner who finished rounds on two earlier review days ends a round with 12 of 12 good, and stays on the round card
- **THEN** about 3 seconds after the round card came the app asks the phone for its rating prompt, once

#### Scenario: A round that did not go well
- **WHEN** fewer than 60 % of the round was good (a word that came back as Hard and a wrong practice answer are not good), or the round had fewer than 5 words and answers, or a swipe of it got "Could not save"
- **THEN** the app does not ask, and the review day still counts

#### Scenario: The learner swiped on
- **WHEN** the learner swipes the round card away, opens another tab or leaves the app before the 3 seconds are over
- **THEN** the app does not ask

#### Scenario: A round card that opens again
- **WHEN** the app is opened again on a round card that was already shown
- **THEN** the app does not ask

#### Scenario: No prompt on this phone
- **WHEN** the app runs from TestFlight or in a browser, or the phone says it has no prompt
- **THEN** the app does not ask and keeps no ask

### Requirement: Rating prompt limits
The app SHALL ask only when rounds were finished on at least 3 different review days and today is not the install day. It SHALL ask at most once in 60 days, at most 3 times in 365 days, and at most once per app version. The values kept for this SHALL be cleared by Delete account and a fresh install.

#### Scenario: The first days
- **WHEN** a learner ends a good round on the install day, or on the second review day with a round
- **THEN** the app does not ask

#### Scenario: Asked not long ago
- **WHEN** the app asked 59 days ago, or 3 times in the last 365 days, or already in this app version
- **THEN** the app does not ask

#### Scenario: Delete account
- **WHEN** the learner deletes the account
- **THEN** the count of review days and the asks are gone, and that day is the install day
