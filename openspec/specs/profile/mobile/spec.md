# profile/mobile Specification

## Purpose
The Profile page: who the learner is, their goal, and the settings they can change later, such as their daily practice time.

## Requirements

### Requirement: Practice time on Profile
Profile SHALL show the daily minimum in the "You" card ("At least 4 min a day", in place of the words a day) and a Settings row "Practice time" with the value ("At least 4 min"). A tap opens the choices 2, 3 and 4 minutes. A pick is saved with `PUT /v1/profile/daily-minutes` and counts from then on. The row "Words a day" is gone.

#### Scenario: Change to 2 minutes
- **WHEN** the learner opens "Practice time" and picks 2
- **THEN** the row says "At least 2 min", the You card says "At least 2 min a day", and the practice clock's goal is 2:00

#### Scenario: The save fails
- **WHEN** the change cannot be saved
- **THEN** the row keeps the old value and the app says it could not save

#### Scenario: A learner from before
- **WHEN** a learner who picked 15 words a day before this change opens Profile
- **THEN** "Practice time" says "At least 4 min" and there is no "Words a day" row

### Requirement: The goal box says the goal the learner picked
The goal box on Profile SHALL show the reason the learner typed themselves when they picked "Other", else the name of the goal they picked ("Work", "Travel", "Pass an exam"), else "Learn more words". It SHALL NOT show the line written from the Kai chat about what the learner wants to reach.

#### Scenario: A goal picked and a line from the chat
- **WHEN** the learner picked "Work" and told Kai "be ready for my job interview on 20 January"
- **THEN** the goal box says "Work"

#### Scenario: Their own reason
- **WHEN** the learner picked "Other" and typed "for my wife"
- **THEN** the goal box says "For my wife"
