## ADDED Requirements

### Requirement: The app checks if the widget is on the phone
On iOS the app SHALL ask iOS which Lockwords widgets are on the phone when it starts and when it comes back to the front. The first time it finds one, it calls `POST /v1/widget/added` with the kinds it found (`lock` for a lock screen widget, `home` for a home screen widget). After a success it does not call again. Android and the web do nothing.

#### Scenario: Widget found
- **WHEN** the learner adds the lock screen widget and comes back to the app
- **THEN** the app calls `POST /v1/widget/added` with `lock`, and the widget card on Review home is gone

#### Scenario: Already told
- **WHEN** the server already has the widget and the app comes back to the front
- **THEN** the app does not call `POST /v1/widget/added`

#### Scenario: Call fails
- **WHEN** `POST /v1/widget/added` fails
- **THEN** no error shows and the app tries again the next time it comes to the front

### Requirement: Kai cheers on the how-to page
When the learner comes back to the how-to page and a Lockwords widget is found, the page SHALL show Kai cheering with a line, then close after 2 seconds.

#### Scenario: Lock screen widget
- **WHEN** a lock screen widget is found on return to the how-to page
- **THEN** Kai cheers, the page says "Your hard words are on your lock screen!" and closes after 2 seconds

#### Scenario: Home screen widget only
- **WHEN** only a home screen widget is found
- **THEN** Kai cheers and the page says "Nice! It's on your home screen. The lock screen shows it more often." and closes after 2 seconds

### Requirement: Not there yet and Stuck
On iOS the how-to page SHALL NOT show "I set it up" while the check works. When the learner comes back to the page and no widget is found, it shows "Not there yet." and a "Stuck?" link. "Stuck?" opens a sheet with four answers; a tap shows one short tip under it.

#### Scenario: Back with no widget
- **WHEN** the learner leaves the how-to page and comes back with no widget on the phone
- **THEN** the page shows "Not there yet." and "Stuck?"

#### Scenario: First open
- **WHEN** the learner opens the how-to page for the first time
- **THEN** no "Not there yet." shows

#### Scenario: Can't find Add Widgets
- **WHEN** the learner taps "I can't find Add Widgets"
- **THEN** the sheet closes and the video jumps to the step where Add Widgets is tapped

#### Scenario: Not in the list
- **WHEN** the learner taps "Lockwords is not in the list"
- **THEN** the tip says "Open Lockwords once, then try again. Still missing? Restart your phone."

#### Scenario: No room
- **WHEN** the learner taps "There is no room"
- **THEN** the tip says "Tap the minus on a widget to remove it, then add Lockwords."

#### Scenario: Face ID
- **WHEN** the learner taps "It asks for Face ID"
- **THEN** the tip says "Unlock your phone first. iPhone needs it to change the lock screen."

#### Scenario: The check cannot run
- **WHEN** iOS gives no answer to the check
- **THEN** the page shows "I set it up" as before, and its tap closes the card as before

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
