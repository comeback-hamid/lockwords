## ADDED Requirements

### Requirement: Continue after the first round
The "All cards done" screen SHALL have one main button, "Continue", while the server says `canContinue: true`. A tap SHALL call `POST /v1/review/next` and open the round it gives. There SHALL be no "Learn 5 more words" button. With `canContinue: false` the screen SHALL say "New words are being prepared." and show no button. Review home SHALL show "Continue" in place of "Start" when the first round of the day is done (no new and no due words) and `canContinue` is true.

#### Scenario: Continue
- **WHEN** the learner taps "Continue" on "All cards done"
- **THEN** the app asks the server for the next round once and opens it inside the tab

#### Scenario: Nothing ready
- **WHEN** the server says `canContinue: false`
- **THEN** the screen says "New words are being prepared." and has no "Continue" button

#### Scenario: The call fails
- **WHEN** the next round cannot be loaded
- **THEN** the screen stays and says so

### Requirement: Practice checks
A round item with `practice: true` SHALL look like every quick check. When the learner skips it, it SHALL leave and its word SHALL NOT come back as a card.

#### Scenario: Skip
- **WHEN** the learner skips a practice check
- **THEN** the next item shows and the round has no new card for that word

### Requirement: Kai's notice in Review
The app SHALL read `GET /v1/kai/notice` when "All cards done" shows. While there is a notice, the screen SHALL show a row with Kai and "Kai has something to say", and a tap SHALL open the Kai chat with the notice.

#### Scenario: A notice waits
- **WHEN** the server has a notice and "All cards done" shows
- **THEN** the row with Kai shows, and a tap opens the chat

### Requirement: The chat with Kai's notice
The chat SHALL show Kai's lines one by one, the translation switch, and options in one language only. In step 1 a tapped option SHALL be sent with `POST /v1/kai/notice/{id}/answer`, and Kai's answer lines SHALL show. In step 2 the "What changed" card SHALL show with "Show my plan", and the app SHALL call `POST /v1/kai/notice/{id}/seen` once.

#### Scenario: Step 1, yes
- **WHEN** the learner taps "Yes, too easy"
- **THEN** the app sends `yes`, shows the tap as the learner's bubble, then Kai's lines, and the row is gone

#### Scenario: Step 2
- **WHEN** the notice has step 2
- **THEN** the chat shows Kai's line, the "What changed" card and "Show my plan", and tells the server it was seen
