## ADDED Requirements

### Requirement: Making the plan
`POST /v1/plan` SHALL start making the learner's plan and answer `202` with its status. The server SHALL pick the template for the learner's level and goal, tailor it with one model call, check the result with code and save it as an ordered list of skeleton decks. `GET /v1/plan/status` SHALL report the steps `pick`, `tailor`, `check`, `first_deck`, `pictures`.

#### Scenario: A plan from a template
- **WHEN** a learner of English at B1 with the goal work posts `/v1/plan`
- **THEN** the template `en-b1-b2-work` is used, the status ends as `ready` with every step done, and the first deck is `ready`

#### Scenario: Asked twice
- **WHEN** the learner posts `/v1/plan` again
- **THEN** no second plan is made and the same status comes back

#### Scenario: No template
- **WHEN** the learned language has no template
- **THEN** the model makes the skeleton and the same routes answer in the same shape

#### Scenario: The model fails
- **WHEN** the tailoring call fails twice
- **THEN** the plan is the template as it is

### Requirement: Reading and changing the plan
`GET /v1/plan` SHALL return the plan as in `docs/v2/contract.md`: `learnedWords` (words swiped Got it or Hard at least once), one sentence for this learner, single-word decks first (named "Random words · <month>", then "<month> 2"), and a learner's own deck right after the deck in use. `PUT /v1/plan/order` SHALL move only decks that are not started. `DELETE /v1/plan/decks/{id}` SHALL remove a deck from the plan.

#### Scenario: Reorder
- **WHEN** the learner sends the plan's deck ids with two not-started decks swapped
- **THEN** the plan comes back in the new order

#### Scenario: A started deck
- **WHEN** the new order moves a deck that is started
- **THEN** the answer is `409` and nothing changes

### Requirement: Only the next two decks are prepared
The server SHALL keep the deck in use and the next two decks ready, and no more. A background job SHALL turn a skeleton deck into a ready one: translation, example, example translation, a meaning for the top band, a picture, and two quick checks per word (fill the gap with 2 options; pick the meaning with 3 options, in the learner's language up to B1). It SHALL prepare more when a deck is started or finished, when the order changes and when a deck is removed.

#### Scenario: After the plan is made
- **WHEN** the plan is ready and the jobs are done
- **THEN** decks 1, 2 and 3 are `ready` and every other deck is `skeleton`

#### Scenario: A deck is moved up
- **WHEN** a skeleton deck is moved to the second place
- **THEN** it is prepared

### Requirement: Deck page and card back
`GET /v1/decks/{id}` SHALL carry `state` and, per word, `cardReady`. `GET /v1/cards/{id}` SHALL return the card back for a ready card and `409` for a word that is not prepared.

#### Scenario: A skeleton deck
- **WHEN** the learner opens a deck that is not prepared
- **THEN** every word has `cardReady: false` and its card answers `409`

### Requirement: The plan in the learner's own language
The plan's `sentence` SHALL be in the app language of the learner: their own language when the app is in it, the learned language otherwise. Every `plan` and `own` deck SHALL carry `titleTranslation`, its name in the learner's own language. Missing ones SHALL be made the next time the plan is read, without making the answer wait.

#### Scenario: A beginner reads the plan
- **WHEN** a Beginner who speaks Spanish and learns English reads their plan
- **THEN** the sentence is in Spanish and every plan deck has a Spanish `titleTranslation`

#### Scenario: A plan made before this rule
- **WHEN** a plan whose decks have no `titleTranslation` is read
- **THEN** the answer comes at once, and a later read has the translations
