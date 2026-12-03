## ADDED Requirements

### Requirement: The word card of the deck page is the review card's back
The card that opens from a word on the deck page SHALL be drawn by the same component as the back side of the review card, in a box with the same room around it as a card in a round inside the Review tab, so its size, ratio and picture crop are the same. It SHALL NOT have the "Make a sentence" button, a flip or a swipe. The X SHALL close it.

#### Scenario: Open and close
- **WHEN** the learner taps a word of a prepared deck
- **THEN** the back side of that word's card shows over the list, and the X closes it

### Requirement: Gray squares before the first review
On a deck row and on the deck page, the level square of a word that was never reviewed (stage 0) SHALL be gray. From stage 1 it SHALL have the level's green.

#### Scenario: A deck that is not started
- **WHEN** no word of a deck was reviewed
- **THEN** all its squares are gray

### Requirement: The dot on the Kai button
The Decks tab SHALL read `GET /v1/kai/notice` every time it opens. While there is a notice, the round Kai button SHALL show a red dot and a tap SHALL open the Kai chat with the notice. Without a notice the button opens the usual Kai chat.

#### Scenario: Notice
- **WHEN** the server has a notice
- **THEN** the Kai button has a dot and opens the notice chat
