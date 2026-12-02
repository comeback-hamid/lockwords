## ADDED Requirements

### Requirement: The speaker plays the kept sound
When a card has a `voiceUrl`, the speaker button SHALL play that sound. The app loads it when the card shows, so the first tap has no delay. With no `voiceUrl`, with a sound that is not loaded yet, or with a sound that fails, the phone's own voice says the word, as before. The sound is heard with the ring switch on silent. The button looks and feels the same (darker while pressed).

#### Scenario: A card with a sound
- **WHEN** the learner taps the speaker on a card whose sound is loaded
- **THEN** the kept sound plays from its start, and the phone's own voice says nothing

#### Scenario: Two quick taps
- **WHEN** the learner taps the speaker again while the sound plays
- **THEN** the sound starts again from its start

#### Scenario: No sound yet
- **WHEN** the card has no `voiceUrl`
- **THEN** the phone's own voice says the word

#### Scenario: The sound did not load
- **WHEN** the card has a `voiceUrl` but the file is not loaded (no connection, a server error)
- **THEN** the phone's own voice says the word
