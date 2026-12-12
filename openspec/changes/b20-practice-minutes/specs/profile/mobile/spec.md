## Purpose

The Profile page: who the learner is, their goal, and the settings they can change later, such as their daily practice time.

## ADDED Requirements

### Requirement: Practice time on Profile
Profile SHALL show the daily minutes in the "You" card ("4 min a day", in place of the words a day) and a Settings row "Practice time" with the value ("4 min"). A tap opens the choices 1, 2, 3 and 4 minutes. A pick is saved with `PUT /v1/profile/daily-minutes` and counts from then on. The row "Words a day" is gone.

#### Scenario: Change to 2 minutes
- **WHEN** the learner opens "Practice time" and picks 2
- **THEN** the row says "2 min", "2 min a day" shows in the You card, and the practice clock's goal is 2:00

#### Scenario: The save fails
- **WHEN** the change cannot be saved
- **THEN** the row keeps the old value and the app says it could not save

#### Scenario: A learner from before
- **WHEN** a learner who picked 15 words a day before this change opens Profile
- **THEN** "Practice time" says "4 min" and there is no "Words a day" row
