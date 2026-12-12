## ADDED Requirements

### Requirement: Kai's first-round message in the Kai tab
After the first round's Day 1 card, the app SHALL open the Kai tab and Kai SHALL say the first-round message as a talk, the same way as Kai's other messages (typing dots, the lines, one option). A tap on the option goes back to Review, and the next round starts. The app asks for messages with `flow=3`.

#### Scenario: Easy first round
- **WHEN** the learner swipes on from the Day 1 card and Kai has the easy first-round message
- **THEN** the Kai tab opens, Kai types, then says the message with "Cool, I’ll keep swiping 👍"
- **AND** a tap on "Cool, I’ll keep swiping 👍" goes back to Review and the next round starts

#### Scenario: About right
- **WHEN** the message has kind fit
- **THEN** Kai says it the same way, with "Cool, I’ll keep swiping 👍", and no card follows

#### Scenario: The result comes later
- **WHEN** the deck-fit check ends after the learner went back to Review
- **THEN** the Kai tab gets its dot, and after the next round card the Kai tab opens with the "What changed" card and "Show my plan", as today

#### Scenario: No message, or it failed to load
- **WHEN** the server has no message or the read fails
- **THEN** Review goes on to the next round, as today

### Requirement: The notice event says what it was
The `kai_notice_shown` event SHALL carry `kind` (easy, hard or fit) and `first_round` (true or false).

#### Scenario: First-round message shown
- **WHEN** the easy first-round message is said
- **THEN** `kai_notice_shown` is sent with `kind: "easy"` and `first_round: true`
