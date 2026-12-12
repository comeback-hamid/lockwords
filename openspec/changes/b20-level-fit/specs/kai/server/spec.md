## ADDED Requirements

### Requirement: The first round is read once
The server SHALL read the learner's first round once, when it is over: the learner made 10 real swipes on new words (no tutorial moves, no swipes taken back with Undo) and answered the first round's quick checks, or the app asked for Kai's message after them. Only learners whose 10th swipe comes after this change ships get the read.

#### Scenario: The round card asks for the message
- **WHEN** a learner made their 10th real swipe on a new word and the app asks for Kai's message
- **THEN** the server reads the first round and makes Kai's first-round message

#### Scenario: Undo
- **WHEN** the learner took back their 10th swipe with Undo
- **THEN** there is no read until a 10th real swipe comes again

#### Scenario: Once
- **WHEN** the learner already had a first-round message
- **THEN** no second first-round message is ever made

#### Scenario: A learner from before
- **WHEN** a learner had 10 or more real swipes on new words before this change shipped
- **THEN** they get no first-round message

### Requirement: The sign of the first round
The server SHALL give the first round one sign from its 10 swipes, with the same shares as Kai's level notice: easy = 4 or more Too easy and at most 1 Hard; hard = 5 or more Hard; else about right. Quick-check answers do not change the sign; they go to the deck-fit check.

#### Scenario: Easy
- **WHEN** the 10 swipes are 5 Too easy, 4 Got it and 1 Hard
- **THEN** the sign is easy

#### Scenario: Mixed is about right
- **WHEN** the 10 swipes are 4 Too easy, 3 Got it and 3 Hard
- **THEN** the sign is about right

#### Scenario: Hard
- **WHEN** 5 of the 10 swipes are Hard
- **THEN** the sign is hard

### Requirement: Kai's first-round message
After the first round, before the next round, Kai SHALL have one message that tells the sign, in the learned language with the learner's own under it, with one casual option. Easy and hard also say Kai is checking the next decks and changes only the ones that do not fit. About right says the plan stays. The message is a tell, never a question.

#### Scenario: Easy
- **WHEN** the sign is easy
- **THEN** Kai says the first words looked **easy**, that it is checking the next decks and will change only the ones that do not fit, with the option "Cool, I’ll keep swiping 👍"
- **AND** the deck-fit check starts (decks/server)

#### Scenario: Hard
- **WHEN** the sign is hard
- **THEN** Kai says some first words were **hard**, that this is normal at the start, and that it is checking the next decks, with the option "Cool, I’ll keep swiping 👍"
- **AND** the deck-fit check starts

#### Scenario: About right
- **WHEN** the sign is about right
- **THEN** Kai says the words fit well and the plan stays as it is, with the option "Cool, I’ll keep swiping 👍"
- **AND** no check starts and nothing changes

### Requirement: The result of the deck-fit check is told
When the deck-fit check ends, Kai SHALL have a second message with the plan change card that exists today. The card counts decks made harder, made easier, and with other words, and adds "Your other next decks already fit you." when some were kept. When no deck changed, the message is one line: "I checked your next decks. They already fit you." When the check failed, Kai says today's line "I could not change your decks this time 😔 Your plan is as it was."

#### Scenario: Two decks changed
- **WHEN** the check made 1 deck harder and gave 1 deck other words, and kept 4
- **THEN** Kai's second message has the card with those lines and "Your other next decks already fit you."

#### Scenario: Nothing changed
- **WHEN** the check kept every deck it looked at
- **THEN** Kai's second message is the one line, with no card

#### Scenario: The check failed
- **WHEN** the model failed twice or its answer was not usable
- **THEN** no deck changed and Kai's second message is today's line "I could not change your decks this time 😔 Your plan is as it was."

### Requirement: The first-round message and the level notice
The first-round message SHALL NOT start Kai's 7-day quiet time. The 20-swipe level notice SHALL count only swipes made after the first round, so the same swipes never move the words twice.

#### Scenario: The notice after the first round
- **WHEN** the learner had the first-round message after 10 swipes
- **THEN** the level notice needs 20 new swipes after those 10 before Kai can speak about the level again

### Requirement: Old apps get the first-round message
Apps that ask for Kai's message with `flow=2` SHALL get the easy and hard first-round messages as a "tell" message (kind easy or hard, one `ok` option) and the result as today's "changed" message. They SHALL NOT get the about-right message. Apps that ask with `flow=3` SHALL get all three; about right has kind `fit`. Old answers keep their shape; new fields are optional.

#### Scenario: Old app, easy
- **WHEN** an app with `flow=2` asks after an easy first round
- **THEN** it gets kind easy, part tell, one `ok` option, and later part changed with the card

#### Scenario: Old app, about right
- **WHEN** an app with `flow=2` asks after an about-right first round
- **THEN** it gets no message

#### Scenario: New app, about right
- **WHEN** an app with `flow=3` asks after an about-right first round
- **THEN** it gets kind fit, part tell, and one `ok` option
