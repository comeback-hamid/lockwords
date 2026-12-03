# Spec Delta

## Purpose
How the server tells us when an AI call or a request fails, without leaking what learners wrote or who they are.

## ADDED Requirements

### Requirement: A failed AI call leaves a trace
When an AI call fails and the server falls back, it SHALL write one log line with the task name, the model, the reason (for example `timeout` or `status 529`) and the time. The line SHALL NOT contain the prompt, the learner's text, an email or a token.

#### Scenario: A deck call times out
- **WHEN** the deck model call times out and the job retries or falls back
- **THEN** one line names the task `make_deck`, the model and `timeout`, and holds no learner text

### Requirement: Errors reach Sentry only when it is on
With `SENTRY_DSN` set, an unhandled server error and each failed AI call SHALL be sent to Sentry with the same fields and no personal data. Without it, the server SHALL start and work as before and send nothing.

#### Scenario: No key
- **WHEN** the server starts with no `SENTRY_DSN`
- **THEN** it works as before and sends nothing

#### Scenario: Unhandled error
- **WHEN** a route throws an error nobody caught and the key is set
- **THEN** Sentry gets the error with the route and the status, and no request body, email or token
