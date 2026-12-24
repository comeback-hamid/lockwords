# decks/server Specification

## Purpose
How the server proposes and makes decks of words for a user, and returns them.

## Requirements

### Requirement: Deck ideas
`GET /v1/deck-ideas` SHALL answer `200` with `{ ideas }`: four different short topics chosen for the goal in the caller's profile. With no profile it answers the ideas for `travel`.

#### Scenario: Travel goal
- **WHEN** a user whose goal is `travel` calls `GET /v1/deck-ideas`
- **THEN** `ideas` is `["Ordering food", "Getting around the city", "Meeting new people", "At the hotel"]`

#### Scenario: Other goals
- **WHEN** users with each of the seven goals call it
- **THEN** each gets four different, non-empty ideas

### Requirement: Propose a deck
`POST /v1/decks` with `{ topic }` (1–80 characters) SHALL create a deck for the caller in state `proposed` and answer `201` with `{ id, topic, title, cefr, reason, wordCount, status, cards }`, where `wordCount` is 10 and `cards` is empty. `cefr` comes from the profile (or `A1`). The caller's profile must exist.

#### Scenario: Propose
- **WHEN** a user with a profile sends `{ "topic": "Ordering food" }`
- **THEN** the answer is `201` with `status: "proposed"`, `wordCount: 10`, a non-empty `title`, and no cards

#### Scenario: No profile
- **WHEN** a user with no profile sends a topic
- **THEN** the answer is `409` with `{ "error": "no_profile" }`

#### Scenario: Bad topic
- **WHEN** `topic` is empty or longer than 80 characters
- **THEN** the answer is `400`

### Requirement: Make the cards
`POST /v1/decks/{id}/generate` SHALL start a background job that fills the caller's proposed deck with exactly `wordCount` cards, and wait up to 20 seconds for it. While the job runs the deck's `status` is `generating`. The answer is `200` with the deck as it is now (`ready` or `generating`). Each card has `word`, `translation`, `example`, `exampleTranslation` and `stage` 0. If the AI fails, the answer is `502` with `{ "error": "generation_failed" }` and nothing is saved.

#### Scenario: Generate
- **WHEN** the owner calls generate on a proposed deck of 10 and the job finishes in time
- **THEN** the answer is `200`, `status` is `ready`, and there are 10 cards in order, each with `stage: 0`

#### Scenario: A bigger deck
- **WHEN** the owner calls generate on a proposed deck with `wordCount` 24
- **THEN** the ready deck has exactly 24 cards

#### Scenario: Slow job
- **WHEN** the job is still running after the wait
- **THEN** the answer is `200` with `status` `generating` and no cards, and reading the deck later shows `ready` with all its cards

#### Scenario: Generate twice
- **WHEN** the owner calls generate again, on a ready deck or while the job runs
- **THEN** no second job starts and the deck never has more than `wordCount` cards

#### Scenario: AI fails
- **WHEN** the AI task throws or returns fewer valid cards than `wordCount`, twice
- **THEN** the answer is `502`, the deck goes back to `proposed` and has no cards

### Requirement: Retry a fast failure
If the first AI try for a deck's cards fails in under 12 seconds, the job SHALL try once more. The words SHALL fit the learner's deck band, goal and interests (see "Deck band" and "Deck words fit the learner").

#### Scenario: Fast failure, then success
- **WHEN** the first AI try fails at once and the second returns 10 good cards
- **THEN** the deck is `ready` with those 10 cards

#### Scenario: Slow failure
- **WHEN** the first AI try fails after more than 12 seconds
- **THEN** there is no second try, and the deck goes back to `proposed`

### Requirement: Read a deck
`GET /v1/decks/{id}` SHALL answer `200` with the deck and its cards in order.

#### Scenario: Read
- **WHEN** the owner reads a ready deck
- **THEN** the answer has the deck fields and its 10 cards

### Requirement: Decks are private
A user SHALL only reach their own decks. Any deck route with another user's deck id, or an unknown id, answers `404`.

#### Scenario: Someone else's deck
- **WHEN** user B calls read or generate with user A's deck id
- **THEN** the answer is `404` and nothing changes

### Requirement: Deck band
The server SHALL give each deck a band from 0 to 4 from the profile's level and word-test result (`knownWords`), as `docs/vocab-engine.md` 2.1 says. Level `brand_new` is band 0. Otherwise a test result wins: under 500 → 1, under 1,500 → 2, under 3,250 → 3, else 4. With no result: `beginner` → 1, `some_basics` → 2, `intermediate` → 3, `advanced` → 4.

#### Scenario: Bands
- **WHEN** the profile is (`brand_new`, 2000), (`advanced`, 400), (`beginner`, 1499), (`some_basics`, 3249), (`beginner`, 3250), (`intermediate`, null), (`advanced`, null)
- **THEN** the bands are 0, 1, 2, 3, 4, 3, 4

### Requirement: Deck words fit the learner
The AI task that makes the cards SHALL receive the learning language, native language, self-rated level, test result, goal (and the learner's own words for "other"), interests, the topic as the learner wrote or tapped it, and the band's text from `docs/vocab-engine.md` 2.2. The model is Claude Sonnet 5.5.

#### Scenario: Learner block
- **WHEN** a learner with goal `other` ("for my wife") and interests `food`, `music` asks for "Ordering food"
- **THEN** the prompt holds "for my wife", "food, music" and "Ordering food"

### Requirement: Mix and measured size
For bands 1–4 the prompt SHALL also hold the difficulty mix: about 35 % at the level and 65 % a bit above the level, with no easy items (3 / 7 of 10 items; Hamid, 2026-12-15), with what "a bit above" means for the level. Band 0 has no mix. For bands 3–4 it SHALL also hold the measured size ("about N of the 5,000 most common words", or "nearly all" at 5,000).

#### Scenario: Advanced learner
- **WHEN** a learner with level `intermediate`, `knownWords` 4700, goal `travel` and interests `food`, `music` asks for "Ordering food"
- **THEN** the prompt holds the band 4 text, the mix, "about 4,700 of the 5,000", "travel", "food, music" and "Ordering food"

#### Scenario: Starting from zero
- **WHEN** a `brand_new` learner asks for a deck
- **THEN** the prompt holds the band 0 text and no mix and no measured size

### Requirement: The difficulty mix of a deck
From A1 up, every prompt that writes the words of a deck SHALL ask for about 35 % items at the learner's level, 65 % items a bit above it and no easy items (Hamid, 2026-12-15). A brand-new learner (A0) SHALL get no shares and no item above the level. The learner's level, the core syllabus and the mix of kinds SHALL NOT change with this mix.

#### Scenario: A deck of 20 for an A2 learner
- **WHEN** the words of a 20-item deck are written for an A2 learner
- **THEN** the prompt asks for 7 items at the level and 13 a bit above, and no easy items
- **AND** it says a bit above is the top of A2 and the first step into B1, and never a rare, long, bookish or expert word

#### Scenario: Brand new
- **WHEN** the words of a deck are written for an A0 learner
- **THEN** the prompt has no difficulty shares and allows no item above the level

#### Scenario: Kai changes a deck
- **WHEN** Kai adds words to a deck of a learner from A1 up, and the deck should not get easier
- **THEN** the prompt asks for about 65 % of the new items a bit above the level, the rest at the level, none easy

### Requirement: What "a bit above" means
"A bit above" SHALL be the top of the learner's level and the first step into the next one: common, short, everyday items, never two levels up. The prompt SHALL say it is never a rare, long, bookish or expert word and never a word of a job or a field. Spares SHALL be a bit above the level, as hard as the deck's hardest items (A0: at the same level).

#### Scenario: The ceiling
- **WHEN** the words of a deck are written for an A1 learner
- **THEN** the prompt says a bit above is "A1 plus", not A2, and that nothing in the deck is a B1 item or higher

#### Scenario: The judges know the mix
- **WHEN** the level judge checks an A1, A2, B1 or B2 deck, or the deck-fit check runs for a learner from A1 up
- **THEN** the judge is told that about 65 % of the deck is a bit above the level on purpose, and what that means for the level
- **AND** it lists as too hard only items that are more than a bit above

### Requirement: A bit above for B2
For B2, "a bit above" SHALL be the most common C1 items, ones a teacher labels C1 in the language's own lists, never C2 (Hamid, 2026-12-14). The B2 level judge SHALL keep a common C1 item and SHALL list C2 items and formal, office, slang or rare C1 items as too hard.

#### Scenario: A common C1 item in a B2 deck
- **WHEN** a B2 deck has "a trade-off" as a bit above
- **THEN** the judge keeps it

#### Scenario: An office word in a B2 deck
- **WHEN** a B2 deck has "remit"
- **THEN** the judge lists it as too hard

### Requirement: The AI answer is checked
Before saving, the server SHALL drop items with no word, translation or example, drop duplicate words (ignoring case), and remove the asterisks around the word in the example. Fewer than 10 items left is a failed try. More than 10 keeps the first 10.

#### Scenario: Duplicates and asterisks
- **WHEN** the model returns 11 items, one a duplicate of another in other case, and examples like "Quiero *pedir* una sopa."
- **THEN** 10 cards are saved, and the example is "Quiero pedir una sopa."

#### Scenario: Too few
- **WHEN** the model returns 10 items and 2 have no translation
- **THEN** the try failed

### Requirement: Random Words decks
A deck SHALL have `kind`: `topic` or `random`. Random decks are titled "Random Words N" (N from 1), are always `ready`, and hold at most 30 cards. A single word goes to the caller's newest random deck that has fewer than 30 cards. When there is none, a new one is made with the next number. Their cards join Review like any new card.

#### Scenario: Full deck
- **WHEN** "Random Words 1" has 30 cards and the user adds a word
- **THEN** "Random Words 2" exists with that one card, and "Random Words 1" still has 30

#### Scenario: Two taps at once
- **WHEN** two add requests for different words arrive together for a user with no random deck
- **THEN** there is one deck "Random Words 1" with both cards

#### Scenario: In Review
- **WHEN** a word was added to a random deck and the user has no other new words
- **THEN** today's round has that card

#### Scenario: Read
- **WHEN** the owner reads a random deck
- **THEN** the answer has `kind: "random"`, the title and its cards in the order they were added

### Requirement: Deck size
A deck SHALL have `wordCount`: how many cards it gets when it is made. It is 10 for a deck proposed with `POST /v1/decks` (onboarding) and 10 to 30 for a deck Kai offers in the New words chat. Every answer that returns a deck includes it.

#### Scenario: Onboarding deck
- **WHEN** a user proposes a deck with `POST /v1/decks`
- **THEN** `wordCount` is 10

#### Scenario: Chat deck
- **WHEN** the owner reads a proposed deck Kai offered with 20 words
- **THEN** `wordCount` is 20 and there are no cards yet

### Requirement: Title translation
A deck SHALL have `titleTranslation`: the title in the user's native language, or null when the deck has none. Every answer that returns a deck includes it.

#### Scenario: A deck from the chat
- **WHEN** the owner reads a deck that Kai offered with the title "Pedir comida" and the translation "Ordering food"
- **THEN** the answer has `title: "Pedir comida"` and `titleTranslation: "Ordering food"`

#### Scenario: An older deck
- **WHEN** the owner reads a deck made in onboarding
- **THEN** `titleTranslation` is null

### Requirement: Remove a card
`DELETE /v1/cards/{id}` SHALL remove the caller's card and answer `204`. The card is no longer in its deck's `cards`, and the deck's `wordCount` is the number of cards left. Another user's card, an unknown id, and a card that is already removed answer `404`.

#### Scenario: Remove a word
- **WHEN** the owner removes one card of a ready deck of 10
- **THEN** the answer is `204`, and reading the deck gives 9 cards and `wordCount: 9`

#### Scenario: Someone else's card
- **WHEN** user B removes user A's card
- **THEN** the answer is `404` and user A's deck still has the card

#### Scenario: Twice
- **WHEN** the owner removes the same card a second time
- **THEN** the answer is `404`

### Requirement: Remove a deck
`DELETE /v1/decks/{id}` SHALL remove the caller's deck and all its cards and answer `204`. After that every deck route answers `404` for that id. Another user's deck, an unknown id, and a removed deck answer `404`. A deck in state `generating` answers `409` with `{ "error": "deck_generating" }` and nothing changes.

#### Scenario: Remove a deck
- **WHEN** the owner removes a ready deck
- **THEN** the answer is `204`, and reading the deck answers `404`

#### Scenario: Someone else's deck
- **WHEN** user B removes user A's deck
- **THEN** the answer is `404` and user A can still read the deck

#### Scenario: Being made
- **WHEN** the owner removes a deck whose status is `generating`
- **THEN** the answer is `409` with `deck_generating`, and the deck is still there

#### Scenario: An idea
- **WHEN** the owner removes a `proposed` deck
- **THEN** the answer is `204`, and generate for that id answers `404`

### Requirement: Random Words decks after a removal
Random Words decks SHALL lose words and be removed like any deck. A random deck has room when it has fewer than 30 cards that are not removed. A removed random deck never takes a word. The number of a new random deck counts every random deck the user ever had, removed ones too. A word that was removed does not count as "already in your words".

#### Scenario: Room again
- **WHEN** "Random Words 1" has 30 cards, the user removes one and adds a new word
- **THEN** the word goes to "Random Words 1", which has 30 cards again

#### Scenario: Deck removed
- **WHEN** the user removes "Random Words 1" and adds a new word
- **THEN** a deck "Random Words 2" is made with that one card

#### Scenario: Add a removed word again
- **WHEN** the user removes a word and Kai gives a new word card with the same word, and the user adds it
- **THEN** the word is added (`already` is false)

### Requirement: Meaning for high levels
When the learner's deck band is the top one (B2–C1), the deck maker SHALL ask for a `meaning` for every word: one short definition in the language being learned. It is saved with the card for the quick checks and SHALL NOT be sent with a card: the card shows the translation at every level (Hamid, 2026-12-23). For lower bands a card has no `meaning`. A meaning that is missing, longer than 140 characters, or that repeats the word itself is not saved; the card is kept.

#### Scenario: Advanced learner
- **WHEN** a learner in the top band makes a deck
- **THEN** every card has a `meaning` in the learned language, and a `translation`

#### Scenario: Beginner
- **WHEN** a beginner makes a deck
- **THEN** no card has a `meaning`

#### Scenario: Bad meaning
- **WHEN** the AI returns a meaning that repeats the word itself
- **THEN** the card is saved without a `meaning`

### Requirement: Deck list
`GET /v1/decks` SHALL answer `200` with `{ decks }`: the caller's ready decks that are not removed, newest first. Each has `id`, `topic`, `title`, `cefr`, `kind`, `words`, `learning`, `hard` and `stages` (the stage of each word, highest first; a known word counts as 5).

#### Scenario: Two decks
- **WHEN** a user has an older deck of 10 new words and a newer deck with 2 words at stage 2
- **THEN** the newer deck is first, with `learning` 2, and the older deck has `words` 10 and `learning` 0

#### Scenario: Someone else's decks
- **WHEN** another user calls it
- **THEN** none of these decks is in their list

### Requirement: Card flags on a deck
The cards of `GET /v1/decks/{id}` SHALL have `hard: true` when the word is hard and `known: true` when it was marked "I know it". Other cards have neither field.

#### Scenario: Hard word
- **WHEN** a word was swiped Hard
- **THEN** its card in the deck has `hard: true`

### Requirement: Restore a known word
`POST /v1/cards/{id}/restore` SHALL bring back a card marked "I know it": it is not known any more, and a card with stage 1 or higher is due today. The answer is `200` with `{ id, stage, known: false }`. A card that is not known answers `409` with `{ "error": "not_known" }`. Another user's card, an unknown id or a removed card answers `404`.

#### Scenario: Restore
- **WHEN** a user restores a stage 2 word they marked "I know it"
- **THEN** it is in today's round again

#### Scenario: Not known
- **WHEN** the card is not known
- **THEN** the answer is `409` and nothing changes

### Requirement: The deck-fit check judges each deck on its own
After an easy or hard first round, and when a level notice starts it, the server SHALL check the learner's next decks one by one, never all in one direction. It asks for each deck: is it easy like the words that felt easy, fine, or does it need to be harder or easier? It keeps a deck that fits. It may make one deck harder and another easier in the same check. It runs in the background; nothing waits for it.

#### Scenario: Easy first round, the next decks already fit
- **WHEN** the first round was easy because its words were the plan's easiest, and the next decks are at the learner's level
- **THEN** the check keeps those decks and changes nothing

#### Scenario: Easy first round, one deck too easy
- **WHEN** the first round was easy and one of the next decks holds mostly words like the ones swiped Too easy
- **THEN** only that deck gets harder; the others stay

#### Scenario: A level notice, not the first round
- **WHEN** the 20-swipe notice saw easy and the learner's next 6 decks are 2 decks like the easy ones and 4 at their level
- **THEN** at most those 2 decks get harder, and the next 10 new words are not swapped one by one

#### Scenario: Both ways
- **WHEN** the model says deck 2 is too easy and deck 5 is too hard
- **THEN** deck 2 gets harder and deck 5 gets easier in the same check

### Requirement: What the deck-fit check reads
The check SHALL make one judge call with Claude Fable (the level-check model) that sees all the data together: the learner, the swipes that gave the sign word by word (the first round's 10, or the notice's last 20), the sign, and the next decks word by word. It SHALL tell the model that these words are a small sample and may have been easy or hard by accident.

#### Scenario: What the model sees
- **WHEN** the check runs
- **THEN** the model sees the learner (languages, pick, word test number and level, plan level and journey, goal)
- **AND** each word of the swipes that gave the sign, with its kind, band (easy, at level, stretch = a bit above the level), English frequency rank when known, its deck's level, the swipe (Too easy, Got it, Hard) and its quick-check answer (right, wrong, none)
- **AND** each next deck with its title, situation and level, and each word's kind, band and rank

#### Scenario: Words of more than one deck
- **WHEN** the notice's 20 swipes cover the end of one deck and the start of another
- **THEN** each word is shown with its own deck and that deck's level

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
The check SHALL look at the next 6 plan decks that are not started, in plan order, and SHALL change at most 3 of them and at most 5 words of a deck. It never touches a started deck (the first deck is started), a deck the learner made, single words, or a deck being prepared. It runs once after the first round and at most once per level notice (so at most once in 7 days), one judge call with one more try, and a failed check changes nothing.

#### Scenario: The model wants more
- **WHEN** the model says 5 decks should change
- **THEN** only the first 3 in plan order change, and the rest are kept

#### Scenario: Too many words
- **WHEN** the model names 8 words to take out of one deck
- **THEN** only the first 5 are changed

#### Scenario: A deck started meanwhile
- **WHEN** the learner starts a deck while the check runs
- **THEN** that deck is not changed

#### Scenario: One check per notice
- **WHEN** a level notice already started a check
- **THEN** no other notice check runs in the next 7 days

#### Scenario: Fewer decks
- **WHEN** the learner has only 2 decks that are not started
- **THEN** the check looks at those 2

### Requirement: A changed deck is ready again
A deck the check changed SHALL be prepared again like a deck of a Kai plan change: its new cards get content, quick checks, pictures and sounds, and the next two decks stay prepared.

#### Scenario: The next deck changed
- **WHEN** the check changed the deck after the first one
- **THEN** its new words are prepared before the learner meets them

### Requirement: At most 40% of a plan is personal
A plan SHALL have at most 40% theme decks (decks made for the learner's goal, job, field of study, hobby, interest or exam), counted over the whole plan and at every point of it after the first four decks (Hamid, 2026-12-23). The first deck SHALL be made for the learner when they told us something, at every level but A0. An A0 plan SHALL have no theme deck. The words of a generic deck SHALL be written without the learner's job, goal or answers.

#### Scenario: The writer makes everything about the goal
- **WHEN** a C1 learner's outline comes back with 30 theme decks and 24 generic decks
- **THEN** the plan has 40 decks, 16 of them theme decks, and the first deck is a theme deck

#### Scenario: Brand new
- **WHEN** an A0 learner says they travel to Japan
- **THEN** the plan has the core topics only
