## ADDED Requirements

### Requirement: Memory numbers
`GET /v1/memory` SHALL answer with `byStage` (six numbers: new, then stages 1 to 5), `new`, `learning`, `mastered` and `gapsInDays`. It counts the words of the learner's prepared decks. It leaves out removed words, "Too easy" words, removed decks and decks that are not prepared. `gapsInDays` comes from the swipe rule itself.

#### Scenario: A mixed bank
- **WHEN** the learner has 2 new words, 6 words at stages 1 to 4 and 2 at stage 5
- **THEN** the answer has `new` 2, `learning` 6, `mastered` 2

### Requirement: The profile as the app shows it
`GET /v1/profile` SHALL answer with the learner's answers, the answers from the Kai chat and the names of both languages; `404 no_profile` before onboarding. `PUT /v1/profile/words-per-day` (5, 10 or 15) and `PUT /v1/profile/app-language` (`native` or `target`) SHALL change that one value and keep every other answer; anything else is `400 bad_request`.

#### Scenario: One value
- **WHEN** words a day is set to 15
- **THEN** the name, the goal and the chat answers are unchanged
