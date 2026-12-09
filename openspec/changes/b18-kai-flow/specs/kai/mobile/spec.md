## ADDED Requirements

### Requirement: Kai's message is a talk in the Kai tab
Kai's message after a round SHALL be said in the Kai tab's chat, never in a page or pop-up of its own. Kai's lines SHALL come as chat bubbles and the message's answers SHALL show as reply options. A tapped answer SHALL go to the server with the text the learner saw, and Kai's reply SHALL come in the same chat.

#### Scenario: Sent from Review
- **WHEN** the Review tab sends the learner to the Kai tab with Kai's message
- **THEN** Kai types, then says the message in the chat, and its answers show as options

#### Scenario: The one answer of a tell
- **WHEN** the learner taps the one answer of a message that only tells
- **THEN** the answer is saved, the message is closed, and the app goes back to the Review tab

#### Scenario: Yes or no
- **WHEN** the learner taps "yes" or "no" on a message that asks
- **THEN** Kai's reply shows in the chat, the message is closed, and "Back to Review" shows when Review sent the learner here

#### Scenario: The answer was not saved
- **WHEN** the server cannot be reached when the learner taps an answer
- **THEN** the learner's bubble is taken back, the options show again, and "Try again" sends the same answer

#### Scenario: The learner opens the Kai tab alone
- **WHEN** Kai has a message and the learner opens the Kai tab by itself
- **THEN** "Kai has a message for you" shows on top, and "Show message" starts the same talk in the chat

### Requirement: Kai's message is read once it is on screen
When the message's lines are on screen the app SHALL mark it read and tell the server it was seen, once. Text the learner types while the message is open SHALL go to Kai with the message. While the message is in the chat, the line on top of the tab SHALL be hidden, and Kai's opening or daily opener SHALL NOT come in under it.

#### Scenario: The message is on screen
- **WHEN** Kai's last line of the message shows
- **THEN** the Kai tab's dot goes and the server is told once that it was seen

#### Scenario: Typed text
- **WHEN** the learner types an answer instead of tapping an option
- **THEN** the text goes to Kai with the message, and a message that asked is closed

### Requirement: Kai types first when the app sends the learner to the Kai tab
Each time the app opens the Kai tab for the learner ("Add your own deck" on Decks, Kai's message after a round, the round Kai button on a card), Kai SHALL first show the typing dots, then ONE line with a pop and a soft tap, and only then the options of that line. The line SHALL NOT show at once.

#### Scenario: Add your own deck
- **WHEN** the learner taps "Add your own deck" on Decks
- **THEN** the Kai tab opens with the typing dots, then "What should your deck be about?"

#### Scenario: The Kai button on a card
- **WHEN** the learner taps the round Kai button on the back of a card
- **THEN** the Kai tab opens with the typing dots, then Kai's one line about that word, then the three options
