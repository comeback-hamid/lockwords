## ADDED Requirements

### Requirement: A round that starts has at least 10 items
When today's own round or a new "Continue" round starts with fewer than 10 items, the server SHALL add practice checks of words the learner has seen, Hard words first, up to 10 items, once. A round with no item of its own is not filled, and a round with nothing to practice stays short. The round-2 practice rules hold.

#### Scenario: Day 2 with 6 items
- **WHEN** the learner has 1 due word and 5 new words and 4 seen words with a check left today
- **THEN** the round has 10 items, the 4 practice checks at the end, a hard word first

#### Scenario: Nothing to practice
- **WHEN** a new learner opens the first round with 5 words a day
- **THEN** the round has its 5 words and 2 checks, no more

### Requirement: Practice later in the same round
A Got it swipe SHALL answer with `practiceLater`, a practice check of that word, when the word has a check type left today and this is not the learner's very first round. The server keeps it until it is done and lists it at the end of the open round. Undo of the swipe takes it back. Hard and Too easy give none.

#### Scenario: Got it in a Continue round
- **WHEN** the learner swipes a new word Got it in a Continue round
- **THEN** the answer carries its meaning check with `practice: true`, and reading the round again lists it at the end

#### Scenario: Wrong answer
- **WHEN** the learner answers that check wrong
- **THEN** the word is Hard: stage 1, back tomorrow
