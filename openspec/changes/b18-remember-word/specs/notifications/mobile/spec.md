## ADDED Requirements

### Requirement: One word a day, scheduled on the phone
With the reminder on and the phone's permission given, the app SHALL schedule local notifications from the server's list (`GET /v1/notifications/words`): one a day at most, for 7 days at most, at 19:00 on the phone's clock, with the title "Do you remember this word?" and the word as the body. Every new schedule replaces the one before. It is made when the app starts, comes to the front, and when a round ends. The app never asks for a push token.

#### Scenario: The app opens
- **WHEN** the app opens at 10:00 with the reminder on and the server sends 7 words
- **THEN** 7 notifications wait, one at 19:00 on each of the next 7 days, today first

#### Scenario: After 19:00
- **WHEN** the app opens at 20:00
- **THEN** nothing is scheduled for today, and tomorrow's word waits at 19:00

#### Scenario: A round was finished today
- **WHEN** the learner finishes a round before 19:00
- **THEN** today's notification is taken away, and the next days stay

#### Scenario: No connection
- **WHEN** the server cannot be reached
- **THEN** the notifications that wait stay as they are, and the app shows no error

#### Scenario: Off, or not allowed
- **WHEN** the reminder is off, or the phone's permission was taken back, or nobody is signed in
- **THEN** no notification waits

#### Scenario: The app is open at 19:00
- **WHEN** a reminder is due while the learner is in the app
- **THEN** it is not shown

### Requirement: The title's language
The title SHALL be in the app's language: the learner's own language for Brand new and Beginner, the learned language for every other level, and the Profile choice "App language" wins. The word itself is never translated.

#### Scenario: A beginner who speaks Persian
- **WHEN** a Beginner whose own language is Persian gets a reminder
- **THEN** the title is in Persian and the body is the word in the learned language

### Requirement: We ask at a good moment, once
The app SHALL never show the system's permission question on first open. After a finished round that is the learner's 2nd round ever, or that is on a later day than their first finished round, a small card SHALL show on the round card: Kai, the line "Can I send you one word a day, so you don't forget it?", and the buttons "Yes, remind me" and "Not now". It never shows on the Day 1 card. Only "Yes, remind me" shows the system's question. After any answer the card never shows again.

#### Scenario: The very first round
- **WHEN** the learner finishes their first round on the first day
- **THEN** no card shows and the system is not asked

#### Scenario: The second round
- **WHEN** the learner finishes their second round
- **THEN** the card shows a moment after the round card

#### Scenario: A later day
- **WHEN** the learner finished one round on day one and finishes a round on day two
- **THEN** the card shows

#### Scenario: Not now
- **WHEN** the learner taps "Not now"
- **THEN** the card closes, the system's question is not shown, and the card never comes back

#### Scenario: Yes
- **WHEN** the learner taps "Yes, remind me" and allows notifications
- **THEN** the reminder is on and the next 7 days are scheduled

#### Scenario: Yes, then no to the system
- **WHEN** the learner taps "Yes, remind me" and then refuses the system's question
- **THEN** the reminder stays off and the app shows nothing more

### Requirement: The Profile switch
Profile → Settings SHALL have the row "Daily word reminder" with On or Off, on iOS and Android. It is On only when the learner turned it on and the phone allows notifications. Turning it on asks the system when it was not asked yet. When the phone does not allow notifications and cannot be asked, the app SHALL say that notifications are off and that they are turned on in the phone's Settings. Turning it off cancels every waiting notification. The web app has no such row.

#### Scenario: Turn on
- **WHEN** the learner taps the row while it is Off and allows notifications
- **THEN** the row says On and the next 7 days are scheduled

#### Scenario: Turn off
- **WHEN** the learner taps the row while it is On
- **THEN** the row says Off and no notification waits

#### Scenario: Blocked in the phone's Settings
- **WHEN** the learner taps the row while the phone blocks notifications for the app
- **THEN** the row stays Off and a pop-up says where to turn them on

### Requirement: A tap opens Review on that word
A tap on a reminder SHALL open the Review tab with that word as the first card, also when the tap starts the app, the same way as a tap on the widget.

#### Scenario: Tap while the app is closed
- **WHEN** the learner taps a reminder and the app starts
- **THEN** Review opens with that word first

### Requirement: Delete account ends the reminder
Delete account SHALL cancel every waiting notification and forget what the phone kept about the reminder (on or off, asked, the rounds counted).

#### Scenario: Delete
- **WHEN** the learner deletes their account
- **THEN** no notification waits, and the new guest is asked again only after their own rounds
