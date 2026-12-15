## ADDED Requirements

### Requirement: Reports of Kai messages
`POST /v1/kai/report` with `{ chat, text, translation?, reason }` SHALL save one report for the learner with the time, and answer `204`. `chat` is `onboarding`, `kai_tab` or `make_sentence`. `reason` is `offensive`, `sexual`, `wrong` or `other`. `text` is 1–4000 characters. The text of a report SHALL NOT be written to logs, analytics or Sentry.

#### Scenario: Saved
- **WHEN** a learner sends a valid report
- **THEN** the answer is `204` and the report is saved with the learner, the chat, the text, the reason and the time

#### Scenario: Bad input
- **WHEN** the reason or the chat is unknown, or the text is empty or too long
- **THEN** the answer is `400` and nothing is saved

#### Scenario: Too many
- **WHEN** a learner has sent 50 reports in the last 24 hours and sends one more
- **THEN** the answer is `429` and nothing is saved

### Requirement: The flag switch
`GET /v1/kai/report-flag` SHALL answer `{ show }`. `show` is `false` only when the server setting `REPORT_FLAG` is `off`. The setting SHALL NOT change `POST /v1/kai/report`.

#### Scenario: Switched off
- **WHEN** `REPORT_FLAG` is `off`
- **THEN** the answer is `{ "show": false }`, and a report is still saved

#### Scenario: Not set
- **WHEN** `REPORT_FLAG` is missing or any other value
- **THEN** the answer is `{ "show": true }`
