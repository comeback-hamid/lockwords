## ADDED Requirements

### Requirement: Report a Kai message on Android
On Android, every Kai chat (the onboarding chat, the Kai tab, Make a sentence) SHALL have one report flag in its top bar once Kai has said something, unless the server hides it. The flag SHALL report Kai's last 5 messages. Press and hold on a message of Kai SHALL report that message, also when the flag is hidden. Both SHALL open a sheet in the app with four reasons and a Send button. On iOS and in a browser there SHALL be neither.

#### Scenario: The flag
- **WHEN** a Kai chat on Android shows messages of Kai
- **THEN** the top bar has one button named "Report Kai's messages", and no message has a button next to it

#### Scenario: The flag is hidden by the server
- **WHEN** the server says the flag is off
- **THEN** there is no flag, and press and hold on a message of Kai still opens the sheet

#### Scenario: The server does not answer
- **WHEN** the app cannot ask the server about the flag
- **THEN** the flag shows

#### Scenario: Press and hold
- **WHEN** the learner presses and holds a message of Kai
- **THEN** the sheet opens for that message; on the learner's own message nothing happens

#### Scenario: Send a report
- **WHEN** the learner opens the sheet, picks "Wrong information" and taps Send
- **THEN** the report goes to the server with the text and the reason, and the sheet says thank you

#### Scenario: No reason picked
- **WHEN** the sheet opens
- **THEN** Send cannot be tapped until a reason is picked

#### Scenario: The report does not arrive
- **WHEN** the server does not take the report
- **THEN** the sheet stays open, says it was not sent, and Send can be tapped again

#### Scenario: iPhone and web
- **WHEN** the same chat opens on iOS or in a browser
- **THEN** there is no flag, press and hold does nothing, and the bubble and the top bar are drawn as before
