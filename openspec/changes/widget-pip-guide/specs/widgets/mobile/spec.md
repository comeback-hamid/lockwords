## ADDED Requirements

### Requirement: Show me while I do it
On iOS, when the phone supports picture in picture, the how-to page SHALL show a button "Show me while I do it" under the step cards. A tap starts picture in picture with the landscape step video (English, muted, in a loop), and the page says "Now lock your phone and hold the lock screen." When the learner comes back to the app, picture in picture stops.

#### Scenario: Start
- **WHEN** the learner taps "Show me while I do it"
- **THEN** a small landscape window plays step 1 and the page says "Now lock your phone and hold the lock screen."

#### Scenario: Back in the app
- **WHEN** the learner comes back to the app while the small window plays
- **THEN** the small window closes and the page shows the step cards

#### Scenario: The learner closes the window
- **WHEN** the learner closes the small window
- **THEN** nothing else changes; the page still shows the step cards and the button

#### Scenario: No picture in picture
- **WHEN** the phone does not support picture in picture, or it fails to start
- **THEN** the button is not shown, or the page stays as it is with no error

#### Scenario: Android
- **WHEN** an Android learner opens the how-to page
- **THEN** there is no "Show me while I do it" button

#### Scenario: Any app language
- **WHEN** the app language is Persian
- **THEN** the button and the page line are in Persian, and the small window shows the English step video
