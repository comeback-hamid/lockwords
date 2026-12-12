# analytics/mobile Specification

## Purpose
What the phone app sends to PostHog about how it is used, and how it keeps the learner's own words out of it.

## Requirements

### Requirement: The phone app records the screen, privately
When analytics is on (see "Analytics is on only in real use"), the iOS and Android app SHALL record the screen with PostHog session replay. The web app SHALL NOT record. Every text box and every chat bubble SHALL be hidden in the recording. Console logs and network calls SHALL NOT be recorded.

#### Scenario: A release build on the phone
- **WHEN** a release build on the cloud starts on an iPhone or Android phone
- **THEN** the PostHog client is made with `enableSessionReplay: true`, text boxes hidden, pictures shown, no logs and no network calls

#### Scenario: The web app
- **WHEN** the web app starts
- **THEN** the PostHog client is made with no screen recording

#### Scenario: A chat line
- **WHEN** a chat bubble (the learner's or Kai's) is on screen
- **THEN** it sits inside a view marked `ph-no-capture`, so the recording shows a block in its place, and the screen reader still reads it
