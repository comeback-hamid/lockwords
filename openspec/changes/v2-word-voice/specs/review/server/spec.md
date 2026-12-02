## ADDED Requirements

### Requirement: A word's sound
The server SHALL make the sound of a card's word once, with the AI voice, in the language the learner learns, and keep it. The sound is made in a background job, never inside a web request. One sound is kept per language and text and shared by every card with that word. A sound that could not be made changes nothing else.

#### Scenario: A new deck
- **WHEN** a deck's words were just made
- **THEN** the deck is ready at once, and a moment later each of its cards has a `voiceUrl`

#### Scenario: The same word again
- **WHEN** a second card has the word "follow up" in the same language
- **THEN** no new sound is made and the card gets the kept one

#### Scenario: The model says something else
- **WHEN** the model's own transcript of the sound is not the word
- **THEN** the sound is not kept, one more try is made, and after a second miss the card has no `voiceUrl`

#### Scenario: No AI key
- **WHEN** the server runs without the OpenAI key
- **THEN** no sound is made and no card has a `voiceUrl`

### Requirement: A card carries its sound
A card that has its sound SHALL carry `voiceUrl` (a full address) in the round and on the deck page; a card with none has no `voiceUrl`. The sound is served at `/voices/{id}` with no login and a one-year cache.

#### Scenario: Reading a sound
- **WHEN** `GET /voices/{id}` is called for a kept sound
- **THEN** the answer is the MP3 with `Cache-Control: public, max-age=31536000, immutable`; an unknown id answers 404
