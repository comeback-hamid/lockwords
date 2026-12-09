## ADDED Requirements

### Requirement: A word shows how far it has grown
The app SHALL show a word the learner has not met yet with no plant (a soil dot), and a planted word with the plant of its stage (seed to full bloom). It SHALL read `planted` from the server and, when the field is missing, treat `stage` 0 as not met. A deck SHALL say "N planted · M to go". A word that reached a higher stage SHALL play the grow animation.

#### Scenario: A new word and a seed
- **WHEN** a deck has a word never swiped and a word swiped Got it today
- **THEN** the first has a soil dot and the second a seed

#### Scenario: An older server
- **WHEN** a card comes without `planted`
- **THEN** a stage 0 card is shown as not met yet
