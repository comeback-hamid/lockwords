## ADDED Requirements

### Requirement: Kai changes the plan
When the learner asks Kai to change their plan, the server SHALL start one plan change in the background and Kai SHALL say in one line that it is working on it. One strong model call gets the decks that can change and the request. Only plan decks that are not started and are not being prepared can change. One change runs at a time per learner, with no limit on how many.

#### Scenario: Harder
- **WHEN** a learner with a started first deck says "too easy, make it harder"
- **THEN** the first deck keeps every word, and decks that were not started get harder words

#### Scenario: Remove and add
- **WHEN** the learner says "no travel decks, add decks about cooking"
- **THEN** unstarted travel decks leave the plan and new cooking decks are in it, as skeletons

#### Scenario: No plan
- **WHEN** a learner with no ready plan asks for a change
- **THEN** no change starts

### Requirement: A plan change is checked before it is saved
The result of a plan change SHALL pass the plan's own check (shape, duplicate words, level rules) before anything is saved. A result that fails saves nothing. A changed deck that was prepared becomes a skeleton again and is prepared again when its turn comes.

#### Scenario: A bad answer
- **WHEN** the model's answer has the wrong shape twice, or would remove more than half of the decks that can change
- **THEN** the plan is unchanged and the change is marked failed

### Requirement: Kai says what changed
When a plan change is done, Kai SHALL say so once, with a card on its first line: the titles of added decks, the number of decks made harder, the number of other changed decks, the titles of removed decks, and that started decks did not change. The options are "Change something else" and "Show my plan"; "Show my plan" carries the action `show_plan`. When the change failed, Kai SHALL say so kindly and the plan is as before.

#### Scenario: Done
- **WHEN** the app sends the event `plan_changed` for a change that is done
- **THEN** Kai's lines come back with the card and the two options, and a second event for the same change brings nothing

#### Scenario: Still working
- **WHEN** the event names a change that is still running
- **THEN** the answer is `409 change_not_ready`

### Requirement: The opening has four options
Kai's opening SHALL be short bubbles (a hello, what Kai can do, "What do you need?") with four options, in this order: Change my plan, Make my own deck, Add a word, Ask a question. When Kai's newest line has no options, reading the chat SHALL give these four as `menu`.

#### Scenario: Open
- **WHEN** the learner opens the chat for the first time
- **THEN** Kai's lines come with the four options, each with its text in the learner's own language

### Requirement: Options in the learner's language
Every tap option SHALL come with its text in the learned language and, when Kai gave one, its text in the learner's own language (`choices`: `text`, `translation`, `action`). `options` (texts only) stays for older app versions.

#### Scenario: A turn
- **WHEN** Kai answers with two options and their translations
- **THEN** the turn and the next read of the chat carry both texts for each option

### Requirement: The single-word deck is named by its month
The word card's button text and the answer of adding a word SHALL name the deck as the plan does: "Random words · December", then "Random words · December 2".

#### Scenario: Add
- **WHEN** a learner adds their first single word in December
- **THEN** the answer's deck title is "Random words · December"

## MODIFIED Requirements

### Requirement: Translation setting
`PUT /v1/kai/chat/translation` with `{ on }` SHALL save the caller's choice. `translationOn` in the chat answer is the saved choice, or, when nothing is saved, `true` for A0, A1 and A2 and `false` for B1 and above. With no CEFR level it is `true` for Brand new, Beginner and Some basics. When the learner kept their own language (`appLanguage` is `native`), it SHALL be `true` whatever the level and the CEFR are. For any other learner who picked the level Intermediate or Advanced, it SHALL be `false` whatever the CEFR is.

#### Scenario: Default by level
- **WHEN** an A2 user and a B1 user who never changed the setting read the chat
- **THEN** the A2 user gets `translationOn: true` and the B1 user gets `false`

#### Scenario: A word test lower than the picked level
- **WHEN** a user picked Intermediate, switched the app to the learned language, got A2 in the word test, never changed the setting and reads the chat
- **THEN** `translationOn` is `false`

#### Scenario: A learner who kept their own language
- **WHEN** a user picked Intermediate, kept their own language, got B2 in the word test, never changed the setting and reads the chat
- **THEN** `translationOn` is `true`

#### Scenario: Saved choice
- **WHEN** the A2 user sends `{ "on": false }` and reads the chat again
- **THEN** `translationOn` is `false`
