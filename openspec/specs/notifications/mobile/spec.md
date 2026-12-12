# notifications/mobile Specification

## Purpose
The daily reminder notification: when the phone shows it, what it says, and when the app asks the learner if they want it.

## Requirements

### Requirement: Rotating reminder texts
The daily reminder SHALL use one of five templates, each an i18n title and body under `notifications.reminder.*`: `waiting`, `know`, `remember`, `just` and `one`. N is the learner's daily minutes. The words come from the server's day (its word, and its `more` words for `know` and `remember`).

#### Scenario: The five texts
- **WHEN** the five templates are shown for a learner with 4 minutes
- **THEN** they read: "Your 4 minutes are waiting" · "Start with “<word>”."; "Do you know these words?" · the words joined by " · "; "Can you remember these words?" · the words joined by " · "; "Just 4 minutes today?" · "“<word>” is waiting for you."; "Do you remember “<word>”?" · "Give it at least 4 minutes today."

#### Scenario: Four minutes, a waiting day
- **WHEN** a learner with 4 minutes gets the `waiting` reminder for "harvest"
- **THEN** the title is "Your 4 minutes are waiting" and the body is "Start with “harvest”."

#### Scenario: Several words
- **WHEN** the `know` template is used on a day with "harvest" and `more` "mild" and "rent"
- **THEN** the body is "harvest · mild · rent"

#### Scenario: Language
- **WHEN** a Beginner who speaks Persian gets a reminder
- **THEN** the title and body texts are in Persian and the words are in the learned language, never translated

### Requirement: Which template a day gets
A pure function SHALL pick the template from the reminder's local day and its word count: the number of days since 2026-01-01, modulo 5, picks templates 1 to 5 in order, so two days in a row never get the same one. A day with one word SHALL swap `know` for `just` and `remember` for `one`, so two days in a row still differ. The waiting reminders are made again when the minutes change.

#### Scenario: Two days in a row
- **WHEN** the reminders of 2026-12-13 and 2026-12-14 are made, each day with 3 words
- **THEN** they use two templates that follow each other in the list

#### Scenario: Only one word
- **WHEN** a day falls on `remember` and has no `more` words
- **THEN** it uses `one`

#### Scenario: The minutes change
- **WHEN** the learner changes to 2 minutes on Profile
- **THEN** the waiting reminders are made again with 2 in their texts

### Requirement: No reminder on a goal day
A learner who reached today's goal SHALL get no reminder today; the reminders of the next days stay. Practice that did not reach the goal does not take today's reminder away. The reminders are made again when the goal is reached, in place of when a round ended. A tap opens practice on the day's word, as before.

#### Scenario: Goal reached before 19:00
- **WHEN** the learner reaches the goal at 08:30
- **THEN** today's 19:00 reminder is taken away

#### Scenario: Two minutes of four
- **WHEN** the learner practiced 2 of 4 minutes before 19:00
- **THEN** today's reminder still comes at 19:00

### Requirement: The reminder ask after a goal
Kai's ask "Can I send you one word a day, so you don't forget it?" SHALL show over the practice more page, not over a round card: after the learner's second reached goal ever, or after a goal reached on a later day than the first one. It never shows over the Day 1 card. The rest of the ask stays as before.

#### Scenario: The second goal
- **WHEN** the learner reaches the goal for the second time and the practice more page shows
- **THEN** about 1.5 seconds later Kai's ask shows over it

#### Scenario: Day one
- **WHEN** the learner reaches the first goal of their life
- **THEN** no ask shows
