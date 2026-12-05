## ADDED Requirements

### Requirement: Show me while I do it
On iOS, when the phone supports picture in picture, the how-to page SHALL show a button "Show me while I do it" under the video. A tap starts picture in picture with the same video, looping and muted, and the page says "Now lock your phone and hold the lock screen." When the learner comes back to the app, picture in picture stops and the video plays on the page again.

#### Scenario: Start
- **WHEN** the learner taps "Show me while I do it"
- **THEN** the video moves to a small window and the page says "Now lock your phone and hold the lock screen."

#### Scenario: Back in the app
- **WHEN** the learner comes back to the app while the small window plays
- **THEN** the small window closes and the video plays on the page

#### Scenario: The learner closes the window
- **WHEN** the learner closes the small window
- **THEN** nothing else changes; the page still shows the video and the button

#### Scenario: No picture in picture
- **WHEN** the phone does not support picture in picture, or it fails to start
- **THEN** the button is not shown, or the page stays as it is with no error

#### Scenario: Android
- **WHEN** an Android learner opens the how-to page
- **THEN** there is no "Show me while I do it" button
