## ADDED Requirements

### Requirement: Spell it only for short items
The server SHALL give Spell it only for an item of 1 or 2 words (words are split by spaces; an item without spaces, as in Chinese, is one word). An item of 3 or more words SHALL NOT come as Spell it: it SHALL get another check type of the learner's level (pick the meaning, or fill the gap from its stage). A Spell it check saved before this rule for a longer item SHALL NOT be used.

#### Scenario: A single word
- **WHEN** an A2 learner's word "March" reaches the stage of Spell it
- **THEN** it can come as Spell it

#### Scenario: A long phrase
- **WHEN** an A2 learner's phrase "Nice to see you again" reaches the stage of Spell it
- **THEN** it comes as pick the meaning (or fill the gap from its stage), never as Spell it

#### Scenario: An old Spell it row
- **WHEN** a longer item already has a Spell it check saved before this rule
- **THEN** that check is not used in any round
