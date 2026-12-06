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

### Requirement: The Kai tab helps add words and decks
The Kai tab SHALL show "+ Add a word" and "+ Make your own deck" above the text box; a tap SHALL show Kai's question at once and send the answer with that question. Every word Kai explains SHALL have "+ Add to my words" under it, or "In My words" when the learner has it. A deck Kai made SHALL show as a card with Open deck. "+ New deck" at the end of Decks SHALL open the Kai tab with "Make your own deck" started.

#### Scenario: Adding a word
- **WHEN** the learner taps "+ Add a word" and types "negotiate"
- **THEN** Kai asked "Which word do you want to add?" at once, and the answer goes to Kai as an answer to that question

#### Scenario: Add to my words
- **WHEN** the learner taps "+ Add to my words" under a word
- **THEN** a card shows the word, its meaning and "Added to My words. It comes in your next round."

### Requirement: Kai speaks first and feels alive
Each time the Kai tab opens, the app SHALL ask for the day's opener and show its new lines; lines of an old opener that was never answered SHALL go. Each new Kai bubble SHALL come with a soft tap and a pop, unless "Sounds and vibration" is off in Profile.

#### Scenario: The day's opener
- **WHEN** the learner opens the Kai tab on a new day
- **THEN** Kai's opener shows with its buttons, and yesterday's unanswered opener is gone
