## ADDED Requirements

### Requirement: Kai's first-round message in the Kai tab
After the first round's Day 1 card, the app SHALL open the Kai tab and Kai SHALL say the first-round message as a talk, the same way as Kai's other messages (typing dots, the lines, one option). A tap on the option goes back to Review, and the next round starts. The app asks for messages with `flow=3`.

#### Scenario: Easy first round
- **WHEN** the learner swipes on from the Day 1 card and Kai has the easy first-round message
- **THEN** the Kai tab opens, Kai types, then says the message with "Cool, I’ll keep swiping 👍"
- **AND** a tap on "Cool, I’ll keep swiping 👍" goes back to Review and the next round starts

#### Scenario: About right
- **WHEN** the message has kind fit
- **THEN** Kai says "Congrats on your first practice! 🎉 The level of your cards looks right. …" with the two options "Cool, I’ll keep swiping 👍" and "Change my plan", and no card follows

#### Scenario: Change my plan from the message
- **WHEN** the learner taps "Change my plan"
- **THEN** it shows as the learner's bubble, goes to Kai's chat as their text with the message's id, and Kai's plan-change talk goes on in the Kai tab (no way back to Review is forced)

#### Scenario: The level notice
- **WHEN** Kai has a 20-swipe level notice (easy tells, hard asks)
- **THEN** it is said in the Kai tab as today, with the new lines about checking the next decks, and its result is the "What changed" card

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
