# Spec Delta: kai/mobile (the daily note)

## ADDED Requirements

### Requirement: The Kai tab's dot follows the daily note
The Kai tab SHALL show its red dot when the server says today's note is ready and not read, or when a level message of Kai is not read. The dot SHALL NOT show while the Kai tab is on screen, and SHALL go away when the Kai tab is opened.

States: loading (no answer yet) = no dot · error (the request failed) = the dot as it was · empty (no note today) = no dot.

#### Scenario: A note waits
- **WHEN** the server answers `note: "ready"` and the learner is on Practice
- **THEN** the Kai tab shows the dot

#### Scenario: The chat is opened
- **WHEN** the learner opens the Kai tab
- **THEN** the dot goes away at once and stays away after the app is opened again that day

#### Scenario: Only a level message
- **WHEN** today's note is read and Kai's level message is not read
- **THEN** the dot shows, as before this change

#### Scenario: The request fails
- **WHEN** the dot request fails
- **THEN** nothing changes on screen and no error is shown

### Requirement: When the app asks for the dot
The app SHALL ask the server for the dot when the tabs show, when the tab changes and when the app comes to the front. After an answer that says the note is being made, it SHALL ask once more 10 seconds later.

#### Scenario: Still being made
- **WHEN** the server answers `note: "making"`
- **THEN** no dot shows, and the app asks again after 10 seconds

#### Scenario: The app comes to the front
- **WHEN** the app comes to the front on another tab than Kai
- **THEN** the dot is asked for again

### Requirement: The note shows at once
When the Kai tab opens and today's note is ready, its lines SHALL show at once with their options, with no typing dots, as the opener does today.

#### Scenario: Read ahead
- **WHEN** the note was read ahead at app start and the learner opens the Kai tab
- **THEN** the note's lines and its 2 or 3 options are on screen with no typing dots

### Requirement: The note's events
The app SHALL record `kai_note_shown` with `note_kind`, `level_band` and `had_dot` the first time a day's note is on screen, and `kai_dot_shown` with `why` (`note` or `notice`) when the dot turns on. `kai_opener_loaded` SHALL also carry `note_kind`. No Kai line and no learner text SHALL be in an event.

#### Scenario: The note is seen
- **WHEN** today's note of kind `close_word` shows for the first time for a B1 learner who had the dot
- **THEN** one `kai_note_shown` is recorded with `note_kind: "close_word"`, `level_band: "mid"`, `had_dot: true`

#### Scenario: Seen twice
- **WHEN** the learner leaves the Kai tab and comes back the same day
- **THEN** no second `kai_note_shown` is recorded
