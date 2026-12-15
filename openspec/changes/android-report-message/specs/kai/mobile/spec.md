## ADDED Requirements

### Requirement: Report a Kai message on Android
On Android, every message of Kai in every Kai chat (the onboarding chat, the Kai tab, Make a sentence) SHALL have a visible report button next to it. A tap SHALL open a sheet in the app with four reasons and a Send button. The learner's own messages SHALL have no report button. On iOS and in a browser there SHALL be no report button.

#### Scenario: The button
- **WHEN** a Kai chat on Android shows a message of Kai and a message of the learner
- **THEN** Kai's message has a button named "Report this message", and the learner's has none

#### Scenario: Send a report
- **WHEN** the learner taps the button, picks "Wrong information" and taps Send
- **THEN** the report goes to the server with the message's text and the reason, and the sheet says thank you

#### Scenario: No reason picked
- **WHEN** the sheet opens
- **THEN** Send cannot be tapped until a reason is picked

#### Scenario: The report does not arrive
- **WHEN** the server does not take the report
- **THEN** the sheet stays open, says it was not sent, and Send can be tapped again

#### Scenario: iPhone and web
- **WHEN** the same chat opens on iOS or in a browser
- **THEN** there is no report button and the bubble is drawn as before
