# notifications/server Specification

## Purpose
The words the server picks for the daily reminder notification, which the phone schedules itself.

## Requirements

### Requirement: A few more words for a reminder day
Each day of `GET /v1/notifications/words` SHALL add an optional `more` list of up to 2 extra words (`{ cardId, word }`), picked by the same rule as the day's word. No word SHALL be used twice in the 7 days, as the day's word or in `more`. With too few words, `more` is shorter or empty. Older apps ignore the field.

#### Scenario: Enough words
- **WHEN** a learner has 30 hard and not-yet-met words
- **THEN** each of the 7 days has its word and 2 words in `more`, and no word shows twice in the 7 days

#### Scenario: Few words
- **WHEN** a learner has only 8 such words
- **THEN** every day that has a word still has it, and `more` holds what is left, without repeats

#### Scenario: An older app
- **WHEN** an app from before this change reads the list
- **THEN** it reads `day`, `cardId` and `word` as before
