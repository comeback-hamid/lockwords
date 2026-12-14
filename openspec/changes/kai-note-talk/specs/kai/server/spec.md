# Spec Delta: kai/server (the talk after the note)

## ADDED Requirements

### Requirement: Every Kai tab answer has 2 or 3 options
An answer to a turn with `tab: true` SHALL have 2 or 3 `choices`, also when Kai's last line ends with a question. When the model gives fewer than 2, the server SHALL add options that fit what just happened; when it gives more than 3, the server SHALL keep 3. The exceptions: a turn that leaves the chat (Practice, a plan change) and the app's own typed questions have none, and a closing has exactly one.

#### Scenario: The model gives no options
- **WHEN** the model answers a tab turn with one line and no options
- **THEN** the turn has 2 or 3 `choices`

#### Scenario: A line that ends with a question
- **WHEN** the model's last line ends with "?" and it gives no options
- **THEN** the turn still has 2 or 3 `choices`

#### Scenario: Leaving the chat
- **WHEN** the turn has `action: "review"`
- **THEN** it has no `choices`

#### Scenario: A turn outside the tab
- **WHEN** a turn comes without `tab`
- **THEN** its options are as before this change

### Requirement: No option is a dead end
An option whose text is only a thanks or an OK SHALL NOT be given. Every option the server adds SHALL lead to a new Kai answer.

#### Scenario: The model offers "Thanks!"
- **WHEN** the model's options are "Thanks!" and "Tell me more"
- **THEN** "Thanks!" is not in the turn's `choices`, and the turn still has 2 or 3

### Requirement: The options under a note
A word note SHALL have 2 or 3 options in this order: first an option that needs one tap and no typing ("Show me an example"); then "Make a sentence with {word}" for a learner from A2, or "Fill the gap" at A0 and A1 (left out when the note itself asks for a sentence); then at most one of: an option about the learner, "+ Add {word}" when the note taught a word the learner does not have, or "Quiz me on {word}". An option that names the word SHALL name it in the learned language.

#### Scenario: A B1 note
- **WHEN** a B1 learner gets a `close_word` note about "trip" that teaches "journey", a word they do not have
- **THEN** its options are "Show me an example", "Make a sentence with journey" or with trip, and "+ Add journey", in that order

#### Scenario: An A1 note
- **WHEN** an A1 learner gets a note
- **THEN** its second option is "Fill the gap" and no option asks for a typed sentence

#### Scenario: The translation switch is off
- **WHEN** the learner's translation switch is off
- **THEN** every option is in the learned language only

### Requirement: A tapped option is answered by its kind
Each option SHALL carry a kind. The server SHALL find the kind of a tap from the options of Kai's newest line, so an app that sends only the text works. An option with no kind (a line saved before this change) SHALL be handled as before.

#### Scenario: An old line
- **WHEN** the learner taps an option of a Kai line saved before this change
- **THEN** the turn is handled as before this change

### Requirement: Taps the server answers with no model call
"Show me an example" SHALL be answered with the sentence that was written and checked with the note. "Fill the gap" SHALL give the card's own example with a gap and 3 words to tap, and SHALL NOT count as a review. "Quiz me" SHALL be the chat quiz as before. "+ Add {word}" SHALL give that word's card with the add button. None of these SHALL call a model.

#### Scenario: The example
- **WHEN** the learner taps "Show me an example" under a note
- **THEN** Kai's answer is the note's checked example sentence, no model is called, and the answer has 2 or 3 new options

#### Scenario: The gap
- **WHEN** an A1 learner taps "Fill the gap" and then taps the right word
- **THEN** Kai says it is right, the card's stage does not change, and new options follow

### Requirement: A good stop
The server SHALL count the learner's turns after the day's note. On the third turn, or the fourth when the third was a sentence that still needs a fix, Kai's answer SHALL be a closing: it answers the turn, its last line is warm and does not end with a question, and it has exactly one option, "Keep going". A tap on "Keep going" SHALL start the count again. Turns of a talk that started from a card, a level message, "Add a word" or "Make a deck" SHALL NOT be counted.

#### Scenario: The third turn
- **WHEN** the learner sends their third turn after today's note
- **THEN** Kai's last line does not end with a question and the turn has exactly one option

#### Scenario: A typed question on the third turn
- **WHEN** the third turn is a question the learner typed
- **THEN** Kai answers the question, and then closes

#### Scenario: Keep going
- **WHEN** the learner taps "Keep going"
- **THEN** Kai goes on, the answer has 2 or 3 options, and the next closing comes after 4 more turns at the earliest

#### Scenario: A talk from a card
- **WHEN** the learner opened Kai from a card's Kai button and sends 5 turns
- **THEN** no closing comes from this rule

### Requirement: Next steps after a sentence
After a sentence Kai judged as not good yet, the options SHALL be "Try again", "Show me a better way to say it" and "Another word", and the sentence ask SHALL stay. After a good sentence the options SHALL have "Show me a better way to say it" and "Another word". A text in the learner's own language SHALL NOT be judged as the made sentence. The rule for when a good sentence counts as a review SHALL stay as it is.

#### Scenario: A sentence with a mistake
- **WHEN** the learner's sentence needs a fix
- **THEN** Kai praises first and gives one short fix, the options are "Try again", "Show me a better way to say it", "Another word", and the next typed text is judged again

#### Scenario: A good sentence on a word due today
- **WHEN** the learner writes a good sentence with a word that is due today and was not swiped today
- **THEN** `review.counted` is true and the word moves like a Got it, as before this change

#### Scenario: A good sentence on a word not due
- **WHEN** the learner writes a good sentence with a word that is not due today
- **THEN** `review.good` is true and `review.counted` is false

#### Scenario: Another word
- **WHEN** the learner taps "Another word"
- **THEN** Kai asks for a sentence with another of their words that qualifies, with no model call

### Requirement: Kai never starts a quiz
In the Kai tab Kai SHALL give a quiz only after the learner tapped or typed "Quiz me" (or "Another quiz").

#### Scenario: A normal talk
- **WHEN** a learner chats for 10 turns and never asks for a quiz
- **THEN** no Kai line of those turns is a quiz

### Requirement: The talk is counted
The server SHALL count `option_tapped` with the option's kind, `sentence_judged` with `good` and `counted`, and `chat_closed` with the number of turns. No learner text and no Kai line SHALL be in a counted event.

#### Scenario: A tap
- **WHEN** the learner taps "Show me an example"
- **THEN** one `option_tapped` row has `kind: "example"`
