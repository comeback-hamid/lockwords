# Spec Delta

## Purpose
How the app tells PostHog what learners do, so Hamid can answer product questions, without sending what a learner wrote or who they are.

## ADDED Requirements

### Requirement: One module sends typed events
The app SHALL send every analytics event through `src/analytics` (`track`, `identify`, `setPerson`, `reset`). An event name SHALL be one of the names in `src/analytics/events.ts`, and every name SHALL be listed in `docs/events.md` with its properties.

#### Scenario: A known event
- **WHEN** code calls `track('card_swiped', { card_id, direction, stage, again, replaced })`
- **THEN** the client gets one event `card_swiped` with those properties

#### Scenario: An unknown name
- **WHEN** code calls `track` with a name that is not in `events.ts`
- **THEN** the typecheck fails

### Requirement: Analytics is on only in real use
The app SHALL send events in a release build that talks to the cloud server. It SHALL send nothing in Jest, in a dev build, or in a build that talks to a local server, unless `EXPO_PUBLIC_ANALYTICS` is `on`. `EXPO_PUBLIC_ANALYTICS=off` SHALL turn it off everywhere. In Jest it is always off.

#### Scenario: Jest
- **WHEN** a test calls `track` and gave no fake client
- **THEN** nothing is sent and no network call is made

#### Scenario: A dev build
- **WHEN** a dev build starts with no flag
- **THEN** no PostHog client is made

#### Scenario: A release build on the cloud
- **WHEN** a release build that talks to the cloud server starts
- **THEN** a PostHog client is made and `app_opened` is sent

### Requirement: Analytics never breaks or slows the app
A call to `track`, `identify`, `setPerson` or `reset` SHALL return at once and SHALL NOT throw, also when the client throws or the phone is offline. An api call SHALL give the same result with or without a tracker.

#### Scenario: The client throws
- **WHEN** the client throws on `capture`
- **THEN** `track` returns and the app goes on

#### Scenario: No tracker
- **WHEN** the api client is made without `analytics`
- **THEN** every call works as before

### Requirement: No personal data in events
An event SHALL NOT contain what the learner typed, their name, a sentence, a line of Kai, the text of a word, a token or an email. Words and decks SHALL go as ids. Before an event is sent, a field with such a name SHALL be dropped, and so SHALL any list or object. A text value SHALL be cut to 300 letters. A server error SHALL carry the status and the route name without ids, never the body.

#### Scenario: A message to Kai
- **WHEN** the learner sends Kai "my private words"
- **THEN** `kai_message_sent` has `where`, `ok` and `error`, and not the text

#### Scenario: A forbidden field
- **WHEN** an event is given a field `text`, `name`, `sentence`, `word`, `token` or `email`
- **THEN** that field is not sent

#### Scenario: A server error
- **WHEN** the server answers 409 to `POST /v1/cards/<id>/swipe`
- **THEN** `server_error` has `status: 409`, `route: /v1/cards/:id/swipe`, `method: POST`

### Requirement: The person is the guest id
After sign-in the app SHALL call `identify` once with the Supabase user id. Person properties SHALL be: learned language, own language, level, CEFR, goal, words a day, app language, app version, app build, platform, and whether a widget was found. Delete account SHALL call `reset`, so the next guest is a new person.

#### Scenario: Sign-in
- **WHEN** the app starts and the guest is signed in
- **THEN** `identify` is sent once with the user id

#### Scenario: Delete account
- **WHEN** the learner deletes the account
- **THEN** `account_deleted` is sent, the person is reset, and the new guest is identified as a new person

### Requirement: Server calls send their events
The api client SHALL send the event of a call after the server said yes: swipes, undo, practice answers, rounds, Kai messages and the Kai tab, deck asked and ready, word added, plan started and made (with the seconds), plan changes, the onboarding profile, words a day, app language, the widget, and delete account. A refused call SHALL send `server_error` and not the event.

#### Scenario: A swipe
- **WHEN** a Got it swipe of a new word is saved
- **THEN** `card_swiped` is sent with `direction: got_it`, the stage, and `kind: new`

#### Scenario: A refused swipe
- **WHEN** the server refuses the swipe
- **THEN** `server_error` is sent and `card_swiped` is not

#### Scenario: The plan is made
- **WHEN** the app asked for the plan and the status becomes `ready`
- **THEN** `plan_made` is sent once with the seconds it took

### Requirement: Screens and phone-side moments
The app SHALL send one `screen` event each time the route changes, with ids taken out of the route. It SHALL also send: the app opened, came to the front or left it; each intro card; each onboarding answer; onboarding finished; the first round started and finished; a round finished with its numbers; the sounds switch; a tap on the widget; and a JS error nobody caught (`app_error` with the message and the top three stack lines).

#### Scenario: A deck page
- **WHEN** the route becomes `/deck/<uuid>`
- **THEN** `screen` is sent with `route: /deck/:id`

#### Scenario: The round card
- **WHEN** the round card comes up at the end of a round
- **THEN** `round_finished` is sent once with the new words, reviewed words and practice numbers

#### Scenario: A JS error
- **WHEN** a JS error is not caught
- **THEN** `app_error` is sent, and the handler that was there before still runs
