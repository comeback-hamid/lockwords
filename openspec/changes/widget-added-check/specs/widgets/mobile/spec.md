## ADDED Requirements

### Requirement: The app knows which widgets are on the phone
On iOS the app SHALL ask iOS which Lockwords widgets are on the phone when it starts and when it comes back to the front, and keep the answer as two facts: a lock screen widget is there (rectangular or inline) and a home screen widget is there (small or medium). The how-to page reads them. If iOS gives no answer, both facts are "unknown". Android and the web do nothing.

#### Scenario: Lock screen widget added
- **WHEN** the learner adds the lock screen widget and comes back to the app
- **THEN** the app knows a lock screen widget is there, and a home screen widget is not

#### Scenario: Widget removed
- **WHEN** the learner removes the home screen widget and comes back to the app
- **THEN** the app knows a home screen widget is not there

#### Scenario: No answer
- **WHEN** iOS gives no answer
- **THEN** both facts are unknown and no error shows

### Requirement: The app tells the server once
The first time the app finds any Lockwords widget, it SHALL call `POST /v1/widget/added` with the kinds it found (`lock`, `home`). After a success it does not call again. A failed call is tried again the next time the app comes to the front, with no error shown.

#### Scenario: First widget
- **WHEN** the app finds a lock screen widget for the first time
- **THEN** it calls `POST /v1/widget/added` with `["lock"]`, and the widget card on Review home is gone

#### Scenario: Already told
- **WHEN** the server already has the widget and the app comes back to the front
- **THEN** the app does not call `POST /v1/widget/added`

#### Scenario: Call fails
- **WHEN** `POST /v1/widget/added` fails
- **THEN** no error shows and the app tries again the next time it comes to the front

### Requirement: No "I set it up" on iOS
The iOS how-to page SHALL NOT show "I set it up". The widget card on Review home goes away when a widget is found or by its X.

#### Scenario: How-to page
- **WHEN** an iOS learner opens the how-to page
- **THEN** there is no "I set it up" button

### Requirement: The widget card comes back once
The X on the widget card SHALL hide it. Review home shows it again once, 2 days after the first X, if no widget was found. After the second X, or once a widget was found, it never shows again.

#### Scenario: First X
- **WHEN** the learner taps X on the widget card
- **THEN** the card is gone, and it is gone the next day too

#### Scenario: Two days later
- **WHEN** 2 days passed since the first X and no widget was found
- **THEN** Review home shows the widget card again

#### Scenario: Second X
- **WHEN** the learner taps X on the card that came back
- **THEN** the card never shows again
