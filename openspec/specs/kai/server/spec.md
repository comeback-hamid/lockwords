# kai/server Specification

## Purpose
How the server lets Kai answer what a learner types in a Kai chat, so a question off the script gets a short, real answer.

## Requirements

### Requirement: Kai reads typed text
`POST /v1/kai/reply` with `{ step, text, options? }` SHALL answer `200` with either `{ onScript: true, answer }` (the text answers the current step) or `{ onScript: false, lines }` (it does not; `lines` is Kai's answer). `step` is one of `name`, `language`, `topic`, `proposed`, `generating`, `ready`. `text` is 1–200 characters. `options` are the reply options on screen (at most 6).

#### Scenario: Shape
- **WHEN** a user sends a valid request
- **THEN** the answer is `200` with `onScript` and either `answer` or `lines`

### Requirement: What counts as an answer
`answer` SHALL be, per step: `name` → the name only (1–40 characters); `language` → `native` or `target`; `topic` → the topic (1–80 characters); `ready` → `practice` or `wordsFirst`. In `proposed` and `generating` every text SHALL be off the script.

#### Scenario: A name
- **WHEN** a user sends `{ step: "name", text: "I'm Maya" }`
- **THEN** the answer is `{ onScript: true, answer: "Maya" }`

#### Scenario: A question instead
- **WHEN** a user sends `{ step: "name", text: "Why do you need my name?" }`
- **THEN** the answer is `{ onScript: false, lines: [...] }` with 1–2 lines

#### Scenario: Language by words
- **WHEN** a user whose native language is English sends `{ step: "language", text: "english please", options: ["English", "Español"] }`
- **THEN** the answer is `{ onScript: true, answer: "native" }`

#### Scenario: While the deck is made
- **WHEN** a user sends any text with `step: "generating"`
- **THEN** the answer has `onScript: false`

#### Scenario: Bad input
- **WHEN** `step` is unknown or `text` is empty or over 200 characters
- **THEN** the answer is `400`

### Requirement: Kai's answer lines
`lines` SHALL be 1–2 short lines (at most 160 characters each), friendly, with an emoji, key words in `**bold**`, in English, and never a question that takes the chat elsewhere.

#### Scenario: Short lines
- **WHEN** the answer is off the script
- **THEN** there are 1 or 2 lines, each at most 160 characters

### Requirement: Kai's answer fails safely
The AI call SHALL time out after 8 seconds. A failed call or an answer that does not match the shape SHALL answer `502` with `{ "error": "kai_unavailable" }`. Nothing is saved.

#### Scenario: AI fails
- **WHEN** the model throws or answers bad JSON
- **THEN** the answer is `502` with `{ "error": "kai_unavailable" }`

### Requirement: Kai knows the learner
The AI call SHALL get the step, the text, the options, and from the caller's profile the learning and native languages and the chat name if saved. With no profile it still answers.

#### Scenario: No profile
- **WHEN** a user with no profile sends a name
- **THEN** the answer is `200`

### Requirement: Kai's onboarding script by language
`GET /v1/kai/script` with `native` and `learning` (1–40 characters each) SHALL answer `200` with `{ native, learning }`: two maps from line key to text with the keys of the English script. English is built in. Another language is translated once by the AI task and kept. Place holders (`{name}`, `{language}`), `**bold**` marks and emoji stay. If a translation fails or misses a key, that map is the English script and nothing is kept.

#### Scenario: English
- **WHEN** both languages are English
- **THEN** both maps are the English script and no AI call is made

#### Scenario: First call for a language
- **WHEN** `native` is Persian and no Persian script is kept
- **THEN** the AI translates it once, it is kept, and `native` has every key

#### Scenario: Second call
- **WHEN** the Persian script is asked for again
- **THEN** no AI call is made

#### Scenario: Bad translation
- **WHEN** the AI answer misses a key or drops a place holder
- **THEN** that map is the English script and nothing is kept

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
After the first round, before the next round, Kai SHALL have one message that tells the sign, in the learned language with the learner's own under it. Easy and hard say Kai is checking the next decks and will change only the ones that do not fit, with one casual option. About right congratulates, says the level looks right, and offers help to change the plan. The message is a tell, never a question.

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
- **THEN** Kai says "Congrats on your first practice! 🎉 The level of your cards looks right. If you have a question or want to change anything, I can help you change your plan."
- **AND** the options are "Cool, I’ll keep swiping 👍" (key `ok`) and "Change my plan" (key `plan`)
- **AND** no check starts and nothing changes

#### Scenario: Change my plan
- **WHEN** the learner answers the about-right message with "Change my plan" (sent as their text in Kai's chat with the message's id)
- **THEN** the message closes and Kai's chat goes on as after the menu item "Change my plan"

#### Scenario: Kai's lines come from the Kai script
- **WHEN** the learner learns Spanish and speaks Persian
- **THEN** every line and option of these messages comes from the Kai script in Spanish, with the Persian line under it

### Requirement: The result of the deck-fit check is told
When a deck-fit check ends (after the first round or after a level notice), Kai SHALL have a message with the plan change card that exists today. The card counts decks made harder, made easier, and with other words, and adds "Your other next decks already fit you." when some were kept. When no deck changed, the message is one line: "I checked your next decks. They already fit you." When the check failed, Kai says today's line "I could not change your decks this time 😔 Your plan is as it was."

#### Scenario: Two decks changed
- **WHEN** the check made 1 deck harder and gave 1 deck other words, and kept 4
- **THEN** Kai's second message has the card with those lines and "Your other next decks already fit you."

#### Scenario: Nothing changed
- **WHEN** the check kept every deck it looked at
- **THEN** Kai's second message is the one line, with no card

#### Scenario: The check failed
- **WHEN** the model failed twice or its answer was not usable
- **THEN** no deck changed and Kai's message is today's line "I could not change your decks this time 😔 Your plan is as it was."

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
- **THEN** it gets kind fit, part tell, and the options `ok` and `plan`

### Requirement: The level notice judges decks one by one
The 20-swipe level notice SHALL keep its sign (the last 20 real swipes on new words: 8 or more Too easy with at most 2 Hard is easy; 10 or more Hard is hard; never fewer than 20, none older than 14 days). It SHALL NOT change the next 10 new words any more. Instead it starts the deck-fit check (decks/server), which judges each next deck on its own, both ways.

#### Scenario: Too easy
- **WHEN** the last 20 swipes give the sign easy
- **THEN** Kai tells: "These words look **easy** for you 😄 I’m checking your next decks, and I’ll only change the ones that don’t fit.", with "Cool, I’ll keep swiping 👍"
- **AND** the deck-fit check starts when the message is made, and no word of the next 10 is swapped

#### Scenario: Too hard
- **WHEN** the last 20 swipes give the sign hard
- **THEN** Kai asks: "Some of your words are **hard** right now. Shall I check your next decks and make the ones that are too hard easier?", with "Yes, please" and "No, I like a challenge"
- **AND** a yes starts the deck-fit check; a no changes nothing

#### Scenario: Easy now, the next decks fit
- **WHEN** the sign is easy but the check finds the next decks at the learner's level
- **THEN** no deck changes and Kai's result is "I checked your next decks. They already fit you."

#### Scenario: Quiet afterwards
- **WHEN** Kai spoke about the level, whatever the answer and whatever the check did
- **THEN** Kai is quiet about the level for 7 days, as today

### Requirement: Old apps and the level notice
Old app builds SHALL keep working with the new notice. Flow 2 apps get the easy message as a tell with `ok`, the hard message as a question with `yes` and `no`, and the result as part `changed`. A yes answer returns the plan change that runs, the shape old apps already read. Rows that were watching the next 10 cards when this ships finish as before.

#### Scenario: Old app, too hard, yes
- **WHEN** a flow 2 app answers yes to the hard question
- **THEN** the reply carries Kai's line and `planChange: { id, state: "working" }`, and the card comes as part changed

#### Scenario: A watch from before
- **WHEN** a learner's row was watching the next 10 cards before this ships
- **THEN** it ends as today (closed, quiet 7 days) and no deck-fit check starts for it

### Requirement: Kai's fixed lines are made ahead of time
For each approved app language, Kai's fixed lines (the onboarding chat, Use it, Kai's notices) SHALL be translated and reviewed before the build and kept in the repo, one file per language. `GET /v1/kai/script` SHALL answer from that file, with no model call and no database read, in the same answer shape as before.

#### Scenario: Persian from the file
- **WHEN** the app asks for the script with `native` Persian and `learning` English
- **THEN** `native` comes from the Persian file and no AI call is made, also on an empty database

#### Scenario: Persian named in its own letters
- **WHEN** `native` is «فارسی» or `fa`
- **THEN** the same Persian file is used

### Requirement: Languages without a file work as before
A language with no file SHALL be translated once and kept in the database, as before.

#### Scenario: Turkish with no file yet
- **WHEN** `native` is Turkish and Turkish has no file
- **THEN** the script is translated once and kept in the database

### Requirement: Kai's files are checked
A server test SHALL fail when a language file misses a key of the English script, or a line breaks a place holder or the count of `**bold**` marks.

#### Scenario: Broken file
- **WHEN** the Persian file lacks `{name}` in `planReady`
- **THEN** the test fails and names the key

### Requirement: Kai's lines are in the learned language
Every line Kai writes in the chat and in the daily opener SHALL be in the learned language, for every level, and its translation SHALL be in the learner's own language. The prompt SHALL NOT tell Kai to write a line in the learner's own language.

#### Scenario: The learner asks for their language
- **WHEN** the learner asks Kai to speak Persian
- **THEN** Kai is told to keep writing in English with easier words and to point at the translation button

### Requirement: A line in the learner's own language is not shown
When the two languages use different letters, the server SHALL check Kai's lines: a line with its two sides the wrong way round is turned back, and a line written only in the learner's own language is left out. An answer with no line in the learned language SHALL be asked for once more, and kept if it comes back the same.

#### Scenario: A total beginner
- **WHEN** an A0 Persian speaker learning English gets an answer with one English line and one Persian line
- **THEN** only the English line is saved and sent, with its Persian translation

### Requirement: Options to say stay in the learned language
An option that is itself a sentence or word to say or write in the learned language SHALL have no translation. Options that are commands or answers to Kai keep their translation, unless it lost a taught word.

#### Scenario: The example sentence as an option
- **WHEN** Kai says "I have **three** bags." and offers the options "I have three bags." (translated to Persian) and "Skip this word"
- **THEN** the first option has no translation and the second keeps its Persian

#### Scenario: Kai marks it
- **WHEN** an option's translation entry is null or the option itself
- **THEN** the option has no translation

### Requirement: Options are written in the learned language
A tap option's text SHALL be in the learned language. An option written in the learner's own language SHALL be turned back when its other side is in the learned language, and left out otherwise.

#### Scenario: A Persian sentence as an option
- **WHEN** Kai puts «من سه چمدان دارم.» in its options for a learner of English
- **THEN** that option is not offered

### Requirement: A sentence in the learner's own language is not the sentence
When Kai asked for a sentence with a word and the learner's next text is not a try (written in their own language, or a tapped option), Kai SHALL be told that it still waits for the sentence and that it must not praise or accept a sentence in the learner's own language. Nothing is judged or counted.

#### Scenario: A Persian sentence
- **WHEN** Kai asked for a sentence with "three" and the learner sends «من سه چمدان دارم.»
- **THEN** the turn has no review, Kai is told about the open ask, and the ask stays on Kai's last line

### Requirement: A tap on a translated option is that option
A text that equals the translation of an option of Kai's newest line SHALL count as a tap on that option, so the server's own answers ("Quiz me", "Practice now", a quiz answer) work with the translation switch on.

#### Scenario: Quiz me in Persian
- **WHEN** the app sends the Persian label of "Quiz me"
- **THEN** the server answers with its own quiz and no model call

### Requirement: The Kai tab's own lines come in both languages
The script SHALL have the three things the app offers when Kai is opened from a card (`tabWordSentence`, `tabWordExamples`, `tabWordQuestion`). `GET /v1/kai/tab-script` SHALL give the lines the Kai tab says itself (Kai's line about a card's word, its three offers, and the questions of "Add a word" and "Make your own deck") in the learned language, each with its translation in the learner's own language (left out when it is the same).

#### Scenario: A Persian speaker learning English
- **WHEN** the app asks for the tab script
- **THEN** every line's text is English and its translation is Persian, with `{word}` kept

### Requirement: Reports of Kai messages
`POST /v1/kai/report` with `{ chat, text, translation?, reason }` SHALL save one report for the learner with the time, and answer `204`. `chat` is `onboarding`, `kai_tab` or `make_sentence`. `reason` is `offensive`, `sexual`, `wrong` or `other`. `text` is 1–4000 characters. The text of a report SHALL NOT be written to logs, analytics or Sentry.

#### Scenario: Saved
- **WHEN** a learner sends a valid report
- **THEN** the answer is `204` and the report is saved with the learner, the chat, the text, the reason and the time

#### Scenario: Bad input
- **WHEN** the reason or the chat is unknown, or the text is empty or too long
- **THEN** the answer is `400` and nothing is saved

#### Scenario: Too many
- **WHEN** a learner has sent 50 reports in the last 24 hours and sends one more
- **THEN** the answer is `429` and nothing is saved

### Requirement: The flag switch
`GET /v1/kai/report-flag` SHALL answer `{ show }`. `show` is `false` only when the server setting `REPORT_FLAG` is `off`. The setting SHALL NOT change `POST /v1/kai/report`.

#### Scenario: Switched off
- **WHEN** `REPORT_FLAG` is `off`
- **THEN** the answer is `{ "show": false }`, and a report is still saved

#### Scenario: Not set
- **WHEN** `REPORT_FLAG` is missing or any other value
- **THEN** the answer is `{ "show": true }`
