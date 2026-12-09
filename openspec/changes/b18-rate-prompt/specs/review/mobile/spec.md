## ADDED Requirements

### Requirement: Rating prompt after a good round
The app SHALL ask for a rating only with the phone's own prompt (Apple's review prompt, Google's In-App Review), and SHALL NOT show a screen or question of its own before it. It SHALL ask about 3 seconds after a round card came in the Review tab, and only when all of these are true: the round went well (at least 60 % good of at least 5 words and answers, where a word that came back as Hard and a wrong practice answer are not good, and no swipe or answer of the round failed to save); rounds were finished on at least 3 different review days; today is not the install day; the app did not ask in the last 60 days, asked fewer than 3 times in the last 365 days, and did not ask in this app version; the learner is still on that round card with the app in front; the phone says it has a prompt. A round card that opens again (a restart, coming back to the tab) SHALL NOT ask. The values kept for this SHALL be cleared by Delete account and a fresh install.

#### Scenario: A good round on the third day
- **WHEN** a learner who finished rounds on two earlier review days ends a round with 12 of 12 good, and stays on the round card
- **THEN** about 3 seconds after the round card came the app asks the phone for its rating prompt, once

#### Scenario: The first days
- **WHEN** a learner ends a good round on the install day, or on the second review day with a round
- **THEN** the app does not ask

#### Scenario: A round that did not go well
- **WHEN** fewer than 60 % of the round was good, or a swipe of it got "Could not save"
- **THEN** the app does not ask, and the review day still counts

#### Scenario: The learner swiped on
- **WHEN** the learner swipes the round card away, opens another tab or leaves the app before the 3 seconds are over
- **THEN** the app does not ask

#### Scenario: Asked not long ago
- **WHEN** the app asked 59 days ago, or 3 times in the last 365 days, or already in this app version
- **THEN** the app does not ask

#### Scenario: No prompt on this phone
- **WHEN** the app runs from TestFlight or in a browser, or the phone says it has no prompt
- **THEN** the app does not ask and keeps no ask

#### Scenario: A round card that opens again
- **WHEN** the app is opened again on a round card that was already shown
- **THEN** the app does not ask
