# Spec Delta: kai/server (the daily note)

## ADDED Requirements

### Requirement: Kai's daily message is a note about a learned word
The first time a review day's message is asked for, the server SHALL make at most one message for that learner and day. Unless a streak day, a due lesson, a praise day or a pick-up of the last talk takes the day, the message SHALL be a word note: `opener.kind` is `note`, it is about one of the learner's own cards, and it has 2 lines at most. The kinds `quiz`, `which_right` and `fill_gap` SHALL never be made as the daily message.

#### Scenario: A normal day
- **WHEN** a learner with words that qualify asks for today's message on a day with no streak, lesson, praise or pick-up
- **THEN** the answer's `opener.kind` is `note`, it has `word` and `cardId` of one of their cards, and `messages` has 1 or 2 Kai lines

#### Scenario: No quiz as the daily message
- **WHEN** the daily message is made on 30 days in a row for one learner
- **THEN** none of them has the kind `quiz`, `which_right` or `fill_gap`

#### Scenario: Asked for again the same day
- **WHEN** today's message exists and it is asked for again
- **THEN** the same message comes back and no model is called

#### Scenario: No profile
- **WHEN** a user with no profile asks for today's message
- **THEN** `opener` is null and both lists are empty

### Requirement: The kind of a note follows the level
The server SHALL pick the note's kind from the learner's plan level: A0 and A1 get `partner`, `opposite` or `phrase`; A2 and B1 get `close_word`, `second_meaning`, `common_mistake` or `family`; B2 and higher get `other_meaning`, `idiom`, `register`, `origin` or `culture`. A Hard word MAY get `memory_trick` at any level. The model never picks the kind.

#### Scenario: A beginner
- **WHEN** a learner at A1 gets a word note
- **THEN** its kind is `partner`, `opposite`, `phrase` or `memory_trick`

#### Scenario: A high level
- **WHEN** a learner at C1 gets a word note
- **THEN** its kind is `other_meaning`, `idiom`, `register`, `origin`, `culture` or `memory_trick`

#### Scenario: A Hard word
- **WHEN** a learner has a Hard word that qualifies and neither of their last 2 notes was a `memory_trick`
- **THEN** the note's kind is `memory_trick` and its word is a Hard word

### Requirement: No kind two days in a row and no word twice
Two word notes on days that follow each other SHALL NOT have the same kind. A word that had a note the learner read SHALL NOT get another note.

#### Scenario: Yesterday's kind
- **WHEN** yesterday's note was `close_word` and today's message is a word note
- **THEN** today's kind is not `close_word`

#### Scenario: A word that had a note
- **WHEN** the learner read a note about "trip" on an earlier day
- **THEN** no later note is about "trip"

#### Scenario: A note never read
- **WHEN** a note about "trip" was made and never read
- **THEN** "trip" may get a note on a later day

### Requirement: Which words qualify for a note
A note's word SHALL be a card of the learner that is planted, not Too easy, not removed, has a translation, and was planted 3 or more review days ago. When no card is that old, the cards planted first SHALL qualify. The server SHALL give the writer at most 5 such words and SHALL accept only one of them as the note's word.

#### Scenario: A word planted today
- **WHEN** a learner has words planted 5 days ago and words planted today
- **THEN** the note is about a word planted 5 days ago

#### Scenario: The first days
- **WHEN** a learner's oldest word was planted yesterday
- **THEN** the note is about one of their first planted words

#### Scenario: The model names another word
- **WHEN** the writer answers with a word that is not one of the words it was given
- **THEN** that answer is not used

#### Scenario: Nothing planted
- **WHEN** a learner has no planted word and no lesson is due
- **THEN** the message is the fixed `new_word` message and no model is called

### Requirement: A note is short and at the learner's level
A note SHALL have 2 lines at most, each with a translation. A line in the learned language SHALL have at most 6 words at A0, 10 at A1, 15 at A2 and B1, and 220 characters from B2. The note's word SHALL be in the first line. A translation SHALL keep the taught word in the learned language.

#### Scenario: Too long
- **WHEN** the writer answers with 3 lines, or an A1 line of 14 words
- **THEN** that answer is not shown as it is: it is written again or the safe note is used

#### Scenario: The word in the translation
- **WHEN** a note teaches "journey" to a Persian speaker
- **THEN** the line's translation has "journey" in it

### Requirement: Every note is fact-checked before it is shown
A word note SHALL be read by a second model call before it is saved. A note the check does not pass SHALL be written once more. A note that does not pass twice SHALL be replaced by a safe note that the server makes with no model call, from the card's own example sentence. A note of kind `origin` SHALL be kept only when the check says it is sure; otherwise the note SHALL be written again as `usage` (how people use the word today). The result of the check SHALL be kept with the note.

#### Scenario: The check passes
- **WHEN** the writer's note passes the check
- **THEN** the note is saved with the verdict `pass`

#### Scenario: A word history that is not sure
- **WHEN** the check of an `origin` note answers not sure
- **THEN** the saved note's kind is `usage`, or the safe note

#### Scenario: Two fails
- **WHEN** the check fails the note and its rewrite
- **THEN** the saved message is the safe note with the card's example, and its verdict is `fallback`

#### Scenario: The model is down
- **WHEN** the writer or the checker throws or times out
- **THEN** the learner still gets a message (the safe note), and the route never answers `502`

### Requirement: The note is made ahead of time
The server SHALL make the day's note in a background job, at most one job per learner and review day. Asking for the dot or for today's message SHALL start the job when today's message does not exist. The dot route SHALL never wait for it. The message route SHALL wait at most 25 seconds and then give the safe note.

#### Scenario: The app starts
- **WHEN** the app asks for the dot and today's note does not exist
- **THEN** the answer comes at once with `note: "making"`, and the note is made in the background

#### Scenario: Two requests at once
- **WHEN** the dot and the message are asked for at the same moment
- **THEN** one note is made and the models are called for one note

#### Scenario: A slow model
- **WHEN** the job has not finished 25 seconds after the message was asked for
- **THEN** the answer is the safe note

### Requirement: The dot on the Kai tab
`GET /v1/kai/dot` SHALL answer `{ dot, opener, notice, note }`, where `note` is `making`, `ready`, `read` or null. `dot` SHALL be true only when `note` is `ready` or a level message waits (`notice`). A note SHALL become read when the Kai tab is opened (`tab_opened`) while the note exists.

#### Scenario: A note waits
- **WHEN** today's note is made and the Kai tab was not opened since
- **THEN** `note` is `ready` and `dot` is true

#### Scenario: The chat is opened
- **WHEN** the app sends `tab_opened` and then asks for the dot
- **THEN** `note` is `read` and `dot` is false (with no level message)

#### Scenario: Only a level message
- **WHEN** today's note is read and a level message waits
- **THEN** `notice` is true and `dot` is true

#### Scenario: Still being made
- **WHEN** the note is being made
- **THEN** `note` is `making` and `dot` is false (with no level message)

### Requirement: A note that was never read is replaced
When a new day's message is saved, the lines of an earlier day's message that was never read SHALL leave the chat and be listed in `removed`. A message that was read SHALL stay in the chat, also when the learner never tapped or typed after it.

#### Scenario: Never read
- **WHEN** yesterday's note was never read and today's is made
- **THEN** yesterday's lines are in `removed` and `GET /v1/kai/chat` does not show them

#### Scenario: Read and not answered
- **WHEN** yesterday's note was read and nothing was tapped
- **THEN** its lines stay in the chat

### Requirement: Kai remembers every note it gave
Every note SHALL be kept. On every Kai turn the model SHALL be told the learner's last 10 daily messages (day, kind, word, read or not). When the learner's text names a word that had a note, the model SHALL also be told that note's lines, however old.

#### Scenario: An old note
- **WHEN** a learner who got a note about "trip" 40 days ago asks "what did you tell me about trip?"
- **THEN** Kai's prompt has the lines of that note

#### Scenario: The last notes
- **WHEN** a learner with 25 notes sends a turn
- **THEN** Kai's prompt lists their last 10 notes

### Requirement: Kai asks for a sentence in about 1 note in 4
From A2 up, a word note MAY ask the learner for a sentence with its word. It SHALL NOT ask on two days that follow each other, and SHALL ask at most once in 4 word notes. A note that asks carries `sentence` with the card, and the next typed text is judged by the rule that exists.

#### Scenario: Not two days in a row
- **WHEN** yesterday's note asked for a sentence
- **THEN** today's note does not

#### Scenario: A beginner
- **WHEN** a learner at A1 gets a note
- **THEN** it does not ask for a sentence

### Requirement: Streak, praise, lessons and picking up the last talk
A streak day (7, 30, 100, 200, 365) SHALL give the `streak` message as before. The teaching moments (`teach_word`, `teach_deck`, also on day 1) SHALL follow their rules as before. `praise` SHALL come only when the learned-word count passed 10, 25, 50, 100 or another 100. `yesterday` SHALL come at most once in 7 days and only when the learner typed in the chat on the review day before. At most one of `praise` and `yesterday` SHALL come in any 4 days.

#### Scenario: Day 1
- **WHEN** a learner's first message ever is made
- **THEN** it is the `teach_word` lesson, as before this change

#### Scenario: Praise is rare
- **WHEN** a learner goes from 24 to 26 learned words
- **THEN** the next message is `praise`, and the one after it is not

### Requirement: Old app builds keep working
Every route of the Kai tab SHALL keep its request and answer shape; only optional fields and new enum values are added. A build that does not ask for the dot SHALL get the note through `POST /v1/kai/opener` and `GET /v1/kai/chat` as normal Kai lines with `choices`.

#### Scenario: An old build
- **WHEN** a build from before this change calls `POST /v1/kai/opener`
- **THEN** it gets `opener`, `messages` and `removed` in the shape it knows, and the note's last line has 2 or 3 `choices`

### Requirement: Notes are counted
The server SHALL count `opener_shown` with the note's kind, `note_read` when a note becomes read, and `note_checked` with the verdict (`pass`, `rewritten`, `fallback`) and the number of tries. No learner text and no Kai line SHALL be in a counted event.

#### Scenario: A rewritten note
- **WHEN** a note passes the check on its second try
- **THEN** one `note_checked` row has the verdict `rewritten` and 2 tries
