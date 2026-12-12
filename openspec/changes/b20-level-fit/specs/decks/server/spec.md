## ADDED Requirements

### Requirement: The deck-fit check judges each deck on its own
After an easy or hard first round, the server SHALL check the learner's next decks one by one, never all in one direction. It keeps a deck that fits, even when the first round was easy or hard. It may make one deck harder and another easier in the same check. It runs in the background; nothing waits for it.

#### Scenario: Easy first round, the next decks already fit
- **WHEN** the first round was easy because its words were the plan's easiest, and the next decks are at the learner's level
- **THEN** the check keeps those decks and changes nothing

#### Scenario: Easy first round, one deck too easy
- **WHEN** the first round was easy and one of the next decks holds mostly words like the ones swiped Too easy
- **THEN** only that deck gets harder; the others stay

#### Scenario: Both ways
- **WHEN** the model says deck 2 is too easy and deck 5 is too hard
- **THEN** deck 2 gets harder and deck 5 gets easier in the same check

### Requirement: What the deck-fit check reads
The check SHALL make one judge call with Claude Fable (the level-check model) that sees all the data together: the learner, the first round word by word, the sign, and the next decks word by word. It SHALL tell the model that 10 words are a small sample and that the first deck may be easy or hard by accident.

#### Scenario: What the model sees
- **WHEN** the check runs
- **THEN** the model sees the learner (languages, pick, word test number and level, plan level and journey, goal)
- **AND** each first-round word with its kind, band (easy, at level, stretch), English frequency rank when known, its deck's level, the swipe (Too easy, Got it, Hard) and its quick-check answer (right, wrong, none)
- **AND** each next deck with its title, situation and level, and each word's kind, band and rank

#### Scenario: A quick check was wrong
- **WHEN** the learner swiped a word Got it and then answered its quick check wrong
- **THEN** the model sees both for that word

#### Scenario: Another language
- **WHEN** the learner learns Spanish
- **THEN** the words carry no rank, and everything else is sent the same way

### Requirement: The answer of the deck-fit check
For each deck it saw, the model SHALL answer one verdict: keep, harder, easier or replace (some words do not fit, the deck's level is right), with a one-sentence reason, and for every verdict but keep the words to take out. The server then has the content writer (OpenAI, Claude Fable as backup) write the new words for the same deck and situation, and runs today's level check on them. A wrong or missing answer for a deck keeps that deck.

#### Scenario: Replace
- **WHEN** the model says deck 3 is "replace" and names 3 words that are too hard
- **THEN** those 3 words get easier words for the same situation, the rest of deck 3 stays, and its level stays

#### Scenario: Unknown deck or word
- **WHEN** the answer names a deck it did not see, or a word that is not in that deck
- **THEN** that part is left out and the deck stays as it is

### Requirement: Limits of the deck-fit check
The check SHALL look at the next 6 plan decks that are not started, in plan order, and SHALL change at most 3 of them and at most 5 words of a deck. It never touches a started deck (the first deck is started), a deck the learner made, single words, or a deck being prepared. It runs once per learner, one model call with one more try, and a failed check changes nothing.

#### Scenario: The model wants more
- **WHEN** the model says 5 decks should change
- **THEN** only the first 3 in plan order change, and the rest are kept

#### Scenario: Too many words
- **WHEN** the model names 8 words to take out of one deck
- **THEN** only the first 5 are changed

#### Scenario: A deck started meanwhile
- **WHEN** the learner starts a deck while the check runs
- **THEN** that deck is not changed

#### Scenario: Fewer decks
- **WHEN** the learner has only 2 decks that are not started
- **THEN** the check looks at those 2

### Requirement: A changed deck is ready again
A deck the check changed SHALL be prepared again like a deck of a Kai plan change: its new cards get content, quick checks, pictures and sounds, and the next two decks stay prepared.

#### Scenario: The next deck changed
- **WHEN** the check changed the deck after the first one
- **THEN** its new words are prepared before the learner meets them
