## ADDED Requirements

### Requirement: Kai is a tab
The app SHALL show three tabs, Decks · Review · Kai. The Kai tab SHALL be Kai's chat with no Close button, and SHALL have a round Profile button that opens the Profile page.

#### Scenario: Opening Profile
- **WHEN** the learner taps the Profile button on the Kai tab
- **THEN** the Profile page opens with a back arrow

### Requirement: Kai's message shows on the Kai tab
While Kai has a message after a round, the Kai tab icon SHALL show a red dot (not while the Kai tab is open), and the Kai tab SHALL show a line on top that opens the message.

#### Scenario: A message waits
- **WHEN** Kai has a message and the learner opens the Kai tab
- **THEN** "Kai has a message for you" shows on top, and "Show message" opens it

### Requirement: Deck pictures are framed
Every deck picture SHALL sit in a frame with a 1px line color border and round corners, on Decks and at the top of a deck page.

#### Scenario: Decks
- **WHEN** the Decks tab shows a deck with a picture
- **THEN** the picture is inside the frame
