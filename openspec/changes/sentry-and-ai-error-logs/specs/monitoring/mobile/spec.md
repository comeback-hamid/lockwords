# Spec Delta

## Purpose
How the iPhone app reports crashes so we can fix them, without sending what a learner wrote or who they are.

## ADDED Requirements

### Requirement: The app reports crashes when a key is set
With `EXPO_PUBLIC_SENTRY_DSN` set, the app SHALL report crashes and unhandled errors to Sentry. Without it, the app SHALL work as before and send nothing.

#### Scenario: No key
- **WHEN** the app starts with no key
- **THEN** it works as before and sends nothing

### Requirement: No personal data in reports
A report SHALL NOT contain a learner's text, email, name, token or word. The user is only an anonymous id.

#### Scenario: Crash on a card
- **WHEN** the app crashes while a word card is on screen
- **THEN** the report holds the error, the screen name and the app version, and not the word
