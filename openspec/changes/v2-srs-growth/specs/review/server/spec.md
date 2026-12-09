## MODIFIED Requirements

### Requirement: Easy swipe
`POST /v1/cards/{id}/swipe` with `{ "direction": "got_it" }` (or the V1 name `easy`) SHALL plant a word the learner never met as a seed (stage 0, due in 1 day), and SHALL move a planted word up one stage (5 at most) and set it due after 1, 3, 7, 30, 30 or 90 days for its new stage 0 to 5. A word grows once per review day. The answer is `200` with `{ id, stage, known, hard, backInDays, again, planted }`. `again` is false.

#### Scenario: New card
- **WHEN** a word that was never swiped is swiped Got it
- **THEN** `stage` is 0, `planted` is true and `backInDays` is 1

#### Scenario: Stage 1 card
- **WHEN** a due stage 1 card is swiped Got it
- **THEN** `stage` is 2 and `backInDays` is 7

#### Scenario: A seed the next day
- **WHEN** a seed is swiped Got it on the next day
- **THEN** `stage` is 1 and `backInDays` is 3

#### Scenario: Top stage
- **WHEN** a due stage 5 word is swiped Got it
- **THEN** `stage` stays 5 and `backInDays` is 90

#### Scenario: A due seed is a review word
- **WHEN** the learner's new words of today are used up and a seed is due
- **THEN** the seed is in the round and its swipe is accepted

### Requirement: Hard swipe
A swipe with `"direction": "hard"` (and a wrong quick-check answer) SHALL keep the word at its stage, set it due in 1 day and mark it hard. A word not met yet is planted as a seed. The second miss in a row on another review day SHALL move the word down one stage, never below 0; every second miss in a row does (the 2nd, the 4th). A Got it ends the row. The hard mark SHALL be cleared by the second Got it in a row. A card is swiped once per review day; `again` is always `false`.

#### Scenario: Hard
- **WHEN** a due stage 4 word is swiped Hard
- **THEN** `stage` is 4, `hard` is true and `backInDays` is 1

#### Scenario: The next day, Easy
- **WHEN** that card is swiped Got it the next day
- **THEN** `stage` is 5, `backInDays` is 90 and `hard` is still true

#### Scenario: Hard again the next day
- **WHEN** a stage 4 word is swiped Hard on two review days in a row
- **THEN** `stage` is 3

#### Scenario: Remembered twice in a row
- **WHEN** a hard word is swiped Got it on two review days in a row
- **THEN** after the first it is still hard, after the second it is not

#### Scenario: A second swipe the same day
- **WHEN** that card is swiped again the same day
- **THEN** the answer is `409`

## ADDED Requirements

### Requirement: Too easy gives a harder word
When a word is swiped Too easy and its deck has spare words, the server SHALL replace it with a harder spare: for English the first spare that is rarer than the word taken out, or the rarest spare left when none is. For other languages it SHALL take the deck's next spare.

#### Scenario: A rarer spare
- **WHEN** "table" is swiped Too easy and the spares are "door", "window", "threshold"
- **THEN** "window" takes its place

### Requirement: Words from before are planted once
The migration SHALL set `planted_at` for every card with a stage above 0 (the day of its last review, or the day it was made) and keep its stage. A card at stage 0 SHALL stay not met.

#### Scenario: An old learner
- **WHEN** a learner has a stage 2 word and a stage 0 word before the migration
- **THEN** the first is a planted young plant and the second is a new word

### Requirement: Old apps keep working
`stage` SHALL stay a number from 0 to 5 in every answer. Every field this change adds (`planted`, `growth`, `plantedWords`, `unseen`, `waitsInDays`, `grew`, `plantedGotItBackInDays`) SHALL be optional for the app.

#### Scenario: An app from before this change
- **WHEN** it reads a round with a due seed
- **THEN** the card has `stage` 0 and every field the app knows
