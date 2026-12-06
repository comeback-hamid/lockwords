## ADDED Requirements

### Requirement: The how-to page shows two widget guides
On iOS the widget how-to page SHALL show two parts, "Lock screen widget" and "Home screen widget". A part for a widget that is not set up shows its step video (playing, muted, in a loop) and a big button: "Set up lock screen widget" or "Set up home screen widget". The page shows no step list. On Android the page stays as it is.

#### Scenario: Page opens, nothing set up
- **WHEN** an iOS learner with no widget opens the how-to page
- **THEN** both parts show their video playing and their button

#### Scenario: Any app language
- **WHEN** the app language is Spanish
- **THEN** the titles and buttons are in Spanish and the videos are the English videos

#### Scenario: Reduce Motion
- **WHEN** the phone has Reduce Motion on
- **THEN** the videos show their first picture and play only after a tap on them

#### Scenario: A video cannot play
- **WHEN** a video fails to load
- **THEN** its part shows the first step as a still picture and the button still works

#### Scenario: Android
- **WHEN** an Android learner opens the how-to page
- **THEN** it shows the drawn phone and the 3 home screen steps, and no videos

### Requirement: The button starts picture in picture
A tap on a set up button SHALL move that part's video to a picture in picture window that keeps playing in a loop, and show a line under the button: "Press the side button, then hold your lock screen." (lock screen) or "Swipe up to go home, then hold an empty spot." (home screen). When the learner comes back to the app, the window closes and the video plays on the page again.

#### Scenario: Lock screen button
- **WHEN** the learner taps "Set up lock screen widget"
- **THEN** a small window plays the lock screen video and the page says "Press the side button, then hold your lock screen."

#### Scenario: Back in the app
- **WHEN** the learner comes back to the app while the window plays
- **THEN** the window closes and the video plays on the page

#### Scenario: The learner closes the window
- **WHEN** the learner closes the small window
- **THEN** nothing else changes

#### Scenario: No picture in picture
- **WHEN** the phone cannot start picture in picture, or the lock screen hides it (the iPhone test)
- **THEN** the button does not start a window; the line says "Watch the video, then press the side button." (or "… then swipe up to go home.") and the video keeps playing on the page

### Requirement: A widget that is set up shows a green box
When the app knows a widget kind is on the phone, its part SHALL show a big green box with a tick and "Lock screen widget is set up" or "Home screen widget is set up", in place of its video and button. When both are set up, the page shows two green boxes and no video. The box changes while the page is open, when the learner comes back to the app.

#### Scenario: Lock screen set up
- **WHEN** the lock screen widget is on the phone and the home screen widget is not
- **THEN** the page shows the green box "Lock screen widget is set up" and the home screen video with its button

#### Scenario: Both set up
- **WHEN** both widget kinds are on the phone
- **THEN** the page shows two green boxes and no video

#### Scenario: Coming back after setting it up
- **WHEN** the learner adds the lock screen widget and comes back to the open page
- **THEN** the lock screen part turns into the green box

#### Scenario: Unknown
- **WHEN** the app cannot tell which widgets are on the phone
- **THEN** both parts show their video and button
