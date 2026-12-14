# Spec Delta: kai/mobile (the talk after the note)

## ADDED Requirements

### Requirement: A closing shows one option
When Kai's newest line has exactly one option, the Kai tab SHALL show it like any other option, with the text box still open for typing.

States: loading (Kai types) = no options · error (the turn failed) = the options from before come back.

#### Scenario: The closing
- **WHEN** Kai's answer has one option, "Keep going"
- **THEN** one option shows above the text box and the learner can still type

### Requirement: The events of a turn
`kai_message_sent` SHALL also carry `how` (`tap` or `typed`), `option_kind` (for a tap, when the server gave one) and `turn` (the turn's number after the day's note, when the server gave one). The app SHALL record `kai_sentence_judged` with `good` and `counted` when a turn's answer has a judged sentence, `kai_chat_closed` with `turns` when a closing shows, and `kai_chat_went_on` when "Keep going" is tapped. No Kai line and no learner text SHALL be in an event.

#### Scenario: A tap on an option
- **WHEN** the learner taps "Show me an example"
- **THEN** `kai_message_sent` has `how: "tap"` and `option_kind: "example"`

#### Scenario: A typed text
- **WHEN** the learner types a question
- **THEN** `kai_message_sent` has `how: "typed"` and no `option_kind`

#### Scenario: A judged sentence
- **WHEN** a turn's answer has `review` with `good: true` and `counted: false`
- **THEN** one `kai_sentence_judged` is recorded with those two values

#### Scenario: An older server
- **WHEN** the server's answer has no option kinds
- **THEN** `kai_message_sent` is recorded with `how` only, and nothing fails
