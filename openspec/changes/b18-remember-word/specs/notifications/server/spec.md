## ADDED Requirements

### Requirement: The words of the daily notification
`GET /v1/notifications/words` SHALL return `{ language, words }` for the signed-in learner. `words` has one word for today and one for each of the next 6 days on the learner's clock (the `X-Time-Zone` header), each as `{ day, cardId, word, translation, kind }`. No word is in the list twice. The list is shorter when the learner has fewer words. The server sends no notification and saves nothing.

#### Scenario: Hard words and next words take turns
- **WHEN** a learner has words swiped Hard and unseen words in the deck in use
- **THEN** the days alternate between `kind: "hard"` and `kind: "next"`, and no word comes twice

#### Scenario: A day keeps its word
- **WHEN** the app asks again the next day and the learner's words did not change
- **THEN** each day that is in both answers has the same word

#### Scenario: Only one kind
- **WHEN** the learner has hard words and no unseen word that is ready
- **THEN** every day has a hard word

#### Scenario: Nothing to show
- **WHEN** the learner has no hard word and no ready unseen word
- **THEN** `words` is empty

#### Scenario: Not signed in
- **WHEN** the call has no valid token
- **THEN** the server returns 401

### Requirement: Which words may be sent
A `hard` word SHALL be a word with the hard mark that is not "Too easy" and not removed, in a ready deck, newest miss first. A `next` word SHALL be a word the learner has not met, with its meaning, not "Too easy" and not removed, in the deck in use or the deck after it when that deck is ready, hardest band first. A card with no translation yet is never sent. A learner never gets another learner's word.

#### Scenario: A skeleton card
- **WHEN** a deck is not prepared yet, or a card has no translation yet
- **THEN** its words are not in the answer

#### Scenario: A deck too far ahead
- **WHEN** an unseen word is in the third deck after the deck in use
- **THEN** it is not in the answer

### Requirement: The language of the notification's text
`language` SHALL be `native` for a learner whose level is Brand new or Beginner and `target` for every other level. The profile's `appLanguage` wins when it is set. With no profile it is `native`.

#### Scenario: A beginner
- **WHEN** the learner's level is Beginner and `appLanguage` is not set
- **THEN** `language` is `native`

#### Scenario: The Profile switch
- **WHEN** an Intermediate learner set `appLanguage` to `native`
- **THEN** `language` is `native`
