## ADDED Requirements

### Requirement: A picture on every deck of the plan
The server SHALL send a `pictureUrl` for every deck in `GET /v1/plan`, of every kind and in every state, from the first read. A deck whose title is a template deck title SHALL show that title's picture from the picture library. Any other deck SHALL show the closest library picture at once, picked without a model call, and SHALL then get its own picture, drawn in the background. Making the plan SHALL NOT wait for a deck's own picture.

#### Scenario: A plan from a template
- **WHEN** a learner's plan was just made from a template
- **THEN** every deck, prepared or not, has a `pictureUrl` that loads with no login

#### Scenario: A deck that is only this learner's
- **WHEN** a deck has a title that no template has (a new topic from tailoring, a Kai plan change, an own deck, a plan made without a template)
- **THEN** it has the closest library picture on the first read, and a moment later its own drawn picture

#### Scenario: The drawing fails
- **WHEN** the image model fails for a deck's own picture
- **THEN** the deck keeps the closest picture, the drawing is tried again at most 3 times with 10 minutes between two tries, and then no more

#### Scenario: A single-word deck
- **WHEN** a single-word deck has no word picture yet
- **THEN** it shows the library picture closest to its words, and its first word's picture once that exists

#### Scenario: A learner who had a plan before this rule
- **WHEN** they read their plan again
- **THEN** every deck has a `pictureUrl`, and the decks that are only theirs get their own pictures in the background
