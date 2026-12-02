## MODIFIED Requirements

### Requirement: Today's round
`GET /v1/review` SHALL answer `200` with `{ items, canLearnMore, cards }`. `items` is the round: the caller's due cards (stage 1–5, not known) oldest due first, then today's new cards (stage 0). An item is `{ kind: "card", card }` or `{ kind: "check", check, card }`. `canLearnMore` is true when a prepared new word is left out by today's number. `cards` is the V1 field (the card of every item) and stays until the app streams are merged. Only cards of the caller's ready decks are listed.

#### Scenario: New deck
- **WHEN** a user with one ready deck of 10 new cards calls it
- **THEN** the 10 cards come back in deck order

#### Scenario: After swiping
- **WHEN** the user swiped 3 cards Got it today
- **THEN** those 3 are not in the list

#### Scenario: More than 20 new cards
- **WHEN** the user has 30 new cards and no profile
- **THEN** 10 come back today

#### Scenario: Daily limit reached
- **WHEN** the user has 30 new cards and swiped 10 of them today
- **THEN** no new card comes back today, and 10 more come back on the next review day

### Requirement: Easy swipe
`POST /v1/cards/{id}/swipe` with `{ "direction": "got_it" }` SHALL move a new card (stage 0) to stage 2 and any other card up one stage (5 at most), and set it due after 1, 3, 7, 14 or 30 days for stage 1 to 5. The V1 name `easy` means the same. The answer is `200` with `{ id, stage, known, hard, backInDays, again }`. A new card is refused with `409` when today's number of new words is used up.

#### Scenario: New card
- **WHEN** a stage 0 card is swiped Got it
- **THEN** `stage` is 2 and `backInDays` is 3

#### Scenario: Stage 1 card
- **WHEN** a due stage 1 card is swiped Got it
- **THEN** `stage` is 2 and `backInDays` is 3

#### Scenario: Top stage
- **WHEN** a due stage 5 card is swiped Got it
- **THEN** `stage` stays 5 and `backInDays` is 30

#### Scenario: The V1 name
- **WHEN** a card is swiped `easy`
- **THEN** the same happens and the history row says `got_it`

### Requirement: I know it swipe
A swipe with `"direction": "too_easy"` (V1 name: `known`) SHALL take the word out of its deck: it is marked known, is never in a round again, is not hard, is not counted as learned and can be restored. When the deck has a spare word, the first spare SHALL take its place as a new card at the end of the deck, and the answer has `replacement: { id, deckId, word }`. The hard mark of any other card stays until the card reaches stage 3 or higher.

#### Scenario: Known
- **WHEN** a card is swiped Too easy
- **THEN** `known` is true, `hard` is false and the card is not in `GET /v1/review` any more

#### Scenario: Hard word leaves the lock screen
- **WHEN** a hard card at stage 2 is swiped Got it
- **THEN** `stage` is 3 and `hard` is false

#### Scenario: Hard word stays
- **WHEN** a hard card at stage 1 is swiped Got it
- **THEN** `stage` is 2 and `hard` is still true

#### Scenario: A spare takes the place
- **WHEN** a word of a plan deck with 5 spares is swiped Too easy
- **THEN** the answer has `replacement` and the deck has 4 spares

#### Scenario: No spare
- **WHEN** the deck has no spare
- **THEN** the word leaves the deck and nothing replaces it

### Requirement: Undo the last swipe
`POST /v1/review/undo` SHALL take back the caller's newest swipe or quick-check answer of today's review day: the card gets the state it had before, and the event is marked undone. The answer is `200` with `{ card }`, and with `check` when the undone event was a quick-check answer. Undoing a Too easy swipe SHALL also remove its spare card and give the spare back to the deck. With nothing to take back today, or right after an undo, the answer is `409` with `{ "error": "nothing_to_undo" }`.

#### Scenario: Undo I know it
- **WHEN** a user swipes a stage 2 card Too easy and calls undo
- **THEN** the card is stage 2, not known, and is in today's round again

#### Scenario: Undo twice
- **WHEN** undo is called twice in a row
- **THEN** the second answer is `409`

#### Scenario: Nothing today
- **WHEN** the user swiped nothing today
- **THEN** the answer is `409`

#### Scenario: Undo Too easy
- **WHEN** a Too easy swipe that brought a spare is undone
- **THEN** the spare card is gone and the deck has its 5 spares again

#### Scenario: Undo an answer
- **WHEN** a wrong quick-check answer is undone
- **THEN** the card has its old stage and the answer carries the check again

### Requirement: Review summary
`GET /v1/review/summary` SHALL answer `200` with `{ day, name, streakDays, today }`. `streakDays` is the number of review days in a row with at least one swipe, ending today, or yesterday when today has none. `today` has `words`, `minutes`, `gotIt`, `hard`, `tooEasy` and `stages`. A right quick-check answer and a good sentence count as Got it; a wrong answer counts as Hard. The V1 fields `easy` and `known` carry the same numbers until the app streams are merged.

#### Scenario: Three days in a row
- **WHEN** the user swiped on each of the last 3 review days, today included
- **THEN** `streakDays` is 3

#### Scenario: Missed a day
- **WHEN** the user swiped 2 days ago and today, but not yesterday
- **THEN** `streakDays` is 1

#### Scenario: Today's numbers
- **WHEN** the user swiped Got it, Hard and Too easy on three cards today
- **THEN** `today.gotIt`, `hard` and `tooEasy` are 1 each

#### Scenario: Minutes
- **WHEN** today's swipes are 10 seconds apart, with one break of 20 minutes
- **THEN** the break counts as 60 seconds

## ADDED Requirements

### Requirement: New words per day
Today's new cards SHALL be limited to the learner's `wordsPerDay` (5, 10 or 15; 10 with no profile) plus what `POST /v1/review/more` added today, less the new words already started today. A Too easy swipe does not use up one of them. New cards are taken in plan order: single-word decks first, then the plan's decks in their order. A plan deck that is not prepared yet stops the list there.

#### Scenario: The deck runs out
- **WHEN** the deck in use has 3 new words left and the number is 10
- **THEN** the round has those 3 and the first 7 of the next deck

### Requirement: Learn 5 more
`POST /v1/review/more` SHALL add 5 to today's number of new words when a prepared new word is waiting, and answer with the round.

#### Scenario: After the round
- **WHEN** a learner who did today's 10 new words posts it
- **THEN** the round has 5 new cards

### Requirement: The spare word is prepared in the background
The card of a spare word (translation, example, picture, quick checks, sound) SHALL be made by a background job. Until then the card is in no round.

#### Scenario: The job is done
- **WHEN** the job of a spare word has run
- **THEN** the card has a translation, an example and quick checks, and can come as a new word

### Requirement: Quick checks in the round
A due card whose last review was a Got it swipe SHALL be able to come as a quick check in place of its card: at most 1 check in every 5 items, never twice a day for one word. The type follows the stage: pick the meaning at stage 1 and 2, fill the gap from stage 3.

#### Scenario: A normal round
- **WHEN** 12 words marked Got it are due
- **THEN** items 5 and 10 are checks and the rest are cards

### Requirement: The first round has two checks
The learner's very first round (no review before) SHALL have exactly 2 checks, a meaning and a gap, each right after cards the learner has just seen.

#### Scenario: Ten words
- **WHEN** a new learner reads the first round of 10 words
- **THEN** it has 12 items: a check after the 3rd card about the 2nd word, and one after the 7th card about the 6th word

### Requirement: Quick-check answers
`POST /v1/checks/{id}/answer` with `{ choice }` SHALL answer `{ correct, stage }`. Right: the word goes up one stage. Wrong: the same as a Hard swipe. `choice: null` (skipped): nothing changes, there is no `correct`, and the word comes back as a normal card. A word that was already swiped today or is not due keeps its level whatever the answer.

#### Scenario: Right
- **WHEN** the right option of a due stage 2 word is sent
- **THEN** `correct` is true and `stage` is 3

#### Scenario: Skipped
- **WHEN** `choice` is null
- **THEN** the card is unchanged and the next round has it as a card

### Requirement: Review home
`GET /v1/review/home` SHALL answer `{ newCount, dueCount, fromDeckTitle, widgetCardOpen }`: the new and due words left in today's round, the deck today's first new word comes from, and whether the widget setup card shows. `POST /v1/widget-card/close` SHALL answer `204` and keep the card closed.

#### Scenario: A new learner
- **WHEN** a learner with a fresh plan and `wordsPerDay` 10 reads it
- **THEN** `newCount` is 10, `dueCount` is 0, `fromDeckTitle` is the first deck's title and `widgetCardOpen` is true
