## ADDED Requirements

### Requirement: The Profile tab
Profile SHALL show: the learner (name, "Learning English · speaks Spanish", level, words a day); their goal in its own box; the settings rows Languages, Words a day, App language, Lock screen widget and Translations in chat; the account rows Save your progress and Delete account; and "Your memory". There is no daily reminder row, no voice row and no subscription row.

#### Scenario: Words a day
- **WHEN** the learner opens Words a day and picks 15
- **THEN** the row and the chip say 15 and the server has the new value

#### Scenario: A save fails
- **WHEN** the server does not take the new value
- **THEN** the old value is back and the page says "Could not save. Try again."

#### Scenario: Translations in chat
- **WHEN** the learner taps the row
- **THEN** the chat's own translation switch changes and is saved

#### Scenario: The widget row
- **WHEN** the learner taps Lock screen widget
- **THEN** a page shows how to add the widget

### Requirement: Your memory
"Your memory" SHALL draw spaced repetition from `GET /v1/memory`: five stops on a line with an arc from each stop to the next, each arc wider than the one before, labelled with its gap ("1 day", "3 days", "1 week", "2 weeks"); under each stop a green square that gets darker and the number of words at that stop; then New, Learning and Mastered, and "Mastered = in your long-term memory." The gaps and the numbers are the server's.

#### Scenario: Numbers
- **WHEN** the server says 62, 48, 41, 29 and 140 words are at the five stops
- **THEN** those numbers stand under the five squares, in that order

### Requirement: The log in page
"Save your progress" SHALL open the log in page: one illustration, "Log in", "So you never lose your progress.", and the three buttons. It has no progress bar.

#### Scenario: A guest
- **WHEN** a guest taps Save your progress
- **THEN** the log in page opens
