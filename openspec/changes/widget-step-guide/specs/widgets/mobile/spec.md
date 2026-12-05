## ADDED Requirements

### Requirement: The how-to page shows 5 step cards
On iOS the widget how-to page SHALL show 5 step cards in place of the drawn phone and the 3 steps. Each card has its number, a picture of the real iPhone screen for that step with a ring on the spot to tap, and one line in the app language. On Android the page stays as it is (drawn phone and 3 home screen steps).

#### Scenario: Page opens on iOS
- **WHEN** an iOS learner opens the how-to page from the widget card or from Profile
- **THEN** the page shows cards 1 to 5 in order, each with its number, picture and line

#### Scenario: English lines
- **WHEN** the app language is English
- **THEN** the lines are "Hold your lock screen, then tap Customize.", "Tap Add Widgets.", "Tap Lockwords.", "Tap the widget." and "Tap the X, tap above the list, then tap Done."

#### Scenario: Another app language
- **WHEN** the app language is Spanish
- **THEN** the 5 lines are in Spanish and the pictures are the same as in English

#### Scenario: Android
- **WHEN** an Android learner opens the how-to page
- **THEN** it shows the drawn phone and the 3 home screen steps, and no step cards

#### Scenario: Screen reader
- **WHEN** VoiceOver is on
- **THEN** each card reads as one item: the number and the line; the picture is not read
