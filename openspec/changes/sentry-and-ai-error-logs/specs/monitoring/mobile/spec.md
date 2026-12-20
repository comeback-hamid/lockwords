# Spec Delta

## Purpose
How the iPhone app reports crashes so we can fix them, without sending what a learner wrote or who they are.

## ADDED Requirements

### Requirement: The app reports crashes when a key is set
With a Sentry key set (`SENTRY.dsn` in `apps/mobile/src/config/monitoring.ts`, or `EXPO_PUBLIC_SENTRY_DSN` for one build), a release iPhone build on the cloud server SHALL report crashes and unhandled errors to Sentry. Without a key, in a dev build, in Jest, on a local server, on Android and in the browser, the app SHALL work as before and send nothing.

#### Scenario: No key
- **WHEN** the app starts with no key
- **THEN** it works as before and sends nothing

### Requirement: No personal data in reports
A report SHALL NOT contain a learner's text, email, name, token or word, the error's free text (it can hold a word), a request, breadcrumbs, or the phone's name, language or time zone. A report keeps the error type and stack, the screen (a route without ids), the app version and build, and the phone's system.

#### Scenario: Crash on a card
- **WHEN** the app crashes while a word card is on screen
- **THEN** the report holds the error type and stack, the screen name and the app version, and not the word, and not the error text
