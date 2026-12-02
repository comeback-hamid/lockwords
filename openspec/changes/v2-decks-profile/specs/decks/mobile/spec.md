## ADDED Requirements

### Requirement: Three tabs, Review first
The app SHALL have the tabs Decks (left), Review (middle) and Profile (right), and SHALL open on Review. There is no New words tab and no Progress tab.

#### Scenario: Start
- **WHEN** a learner who finished onboarding opens the app
- **THEN** the Review tab shows, and the tab bar reads Decks · Review · Profile

### Requirement: The Decks tab shows the plan
The Decks tab SHALL show the learner's plan from `GET /v1/plan`: a green band with "Your next 1,000 words", the count of learned words, a bar and the plan's sentence; a gray strip with the number of decks and Edit; and one row per deck with its picture, its name, its words and how many are being learned, and one level square per word. The plan is read again each time the tab shows. A round Kai button opens the Kai chat full screen; an X closes it.

#### Scenario: A plan
- **WHEN** the plan has 40 decks and 360 learned words
- **THEN** the band says "360 OF 1,000 WORDS", the strip says "YOUR DECKS · 40", and each deck has a row

#### Scenario: No plan yet
- **WHEN** the server has no plan for this learner
- **THEN** the tab offers "Make my plan", asks the server for a plan, and shows the plan when the server says it is ready

#### Scenario: The plan does not load
- **WHEN** the plan cannot be read
- **THEN** the tab says so and offers "Try again"

### Requirement: Edit moves decks
Edit SHALL give every deck that may move a drag handle. Dragging it moves the deck, and the new order is sent with `PUT /v1/plan/order`. A started deck and a single-word deck have no handle. A deck cannot be dragged past a started deck. The change shows at once; if the server refuses it, the old order comes back.

#### Scenario: Move
- **WHEN** the learner moves "Travel problems" one place up
- **THEN** the list shows the new order at once and the server gets every plan and own deck in that order, with no single-word deck

#### Scenario: Refused
- **WHEN** the server refuses the new order
- **THEN** the old order is back and the page says "Could not move the deck."

### Requirement: Edit deletes decks
In Edit, pulling a row left SHALL show Delete. Delete asks first, then calls `DELETE /v1/plan/decks/{id}`. The first time Edit opens on an install, one row slides left, shows Delete and slides back, as a hint.

#### Scenario: Delete
- **WHEN** the learner pulls a row left, taps Delete and says yes
- **THEN** the row is gone and the server is told

#### Scenario: The hint plays once
- **WHEN** Edit opens for the second time
- **THEN** no row slides by itself

### Requirement: The deck page
The deck page SHALL list the deck's words (not the "Too easy" ones) under the deck's name. In a prepared deck a tap on a word SHALL open that word's card alone, back side only: picture, word, sound, meaning, example. It has an X and no flip, no swipe and no "Make a sentence". In a deck that is not prepared no card opens and the page says "Cards come when you get close to this deck." A pull to the left removes a word. The page has no button to practice, start or remove the deck.

#### Scenario: A prepared deck
- **WHEN** the learner taps "follow up" in a prepared deck
- **THEN** its card opens over the list with its picture, meaning and example, and the speaker says the word

#### Scenario: A deck that is not prepared
- **WHEN** the learner taps a word of a deck that is not prepared
- **THEN** nothing opens

### Requirement: PlanView takes a plan and nothing else
`PlanView` SHALL draw the band, the strip and the rows from a `Plan` object alone. With no handlers its rows open nothing and it has no Edit.

#### Scenario: In the onboarding pop-up
- **WHEN** it is given a plan and no handlers
- **THEN** it shows the plan, and a tap on a row does nothing
