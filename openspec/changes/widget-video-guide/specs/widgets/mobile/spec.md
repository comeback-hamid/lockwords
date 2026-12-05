## ADDED Requirements

### Requirement: The how-to page shows a video of the steps
On iOS the widget how-to page SHALL show a silent video of the real lock screen steps at the top, in place of the drawn phone. The video plays by itself in a loop with no sound. A circle on the video marks each tap. Under it are the three step texts in the app language. The step the video shows right now is highlighted. On Android the page stays as it is (drawn phone and steps).

#### Scenario: Page opens on iOS
- **WHEN** an iOS learner opens the how-to page from the widget card or from Profile
- **THEN** the video plays from the start, muted, and step 1 is highlighted

#### Scenario: The video reaches step 2
- **WHEN** the video passes the time where step 2 starts
- **THEN** step 2 is highlighted and step 1 is not

#### Scenario: Loop
- **WHEN** the video ends
- **THEN** it starts again and step 1 is highlighted

#### Scenario: Tap on a step
- **WHEN** the learner taps step 3
- **THEN** the video jumps to where step 3 starts and step 3 is highlighted

#### Scenario: Pause
- **WHEN** the learner taps the pause button
- **THEN** the video stops and the highlighted step stays; a second tap plays it again

#### Scenario: Reduce Motion
- **WHEN** the phone has Reduce Motion on
- **THEN** the video shows its first frame and does not play until the learner taps play

#### Scenario: Android
- **WHEN** an Android learner opens the how-to page
- **THEN** it shows the drawn phone and the home screen steps, and no video

#### Scenario: The video cannot load
- **WHEN** the video file fails to play
- **THEN** the page shows the drawn phone in its place and the steps still show

### Requirement: Step 2 names the Add Widgets box
The iOS step 2 text SHALL be "Tap Add Widgets under the clock." in English, with its translation in every app language.

#### Scenario: English
- **WHEN** the app language is English
- **THEN** step 2 reads "Tap Add Widgets under the clock."
