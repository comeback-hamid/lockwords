## Purpose

The daily reminder notification: when the phone shows it, what it says, and when the app asks the learner if they want it.

## ADDED Requirements

### Requirement: The reminder speaks of the minutes
The daily reminder SHALL have the title "Your N minutes are waiting" (N = the learner's daily minutes; "Your 1 minute is waiting" for 1) and the body "Do you remember “<word>”?" with the server's word for that day. The title and body text are in the app's language; the word is never translated. A tap opens practice on that word, as before.

#### Scenario: Four minutes
- **WHEN** a learner with 4 minutes gets the reminder for "harvest"
- **THEN** the title is "Your 4 minutes are waiting" and the body is "Do you remember “harvest”?"

#### Scenario: The minutes change
- **WHEN** the learner changes to 2 minutes on Profile
- **THEN** the waiting reminders are made again with "Your 2 minutes are waiting"

### Requirement: No reminder on a goal day
A learner who reached today's goal SHALL get no reminder today; the reminders of the next days stay. Practice that did not reach the goal does not take today's reminder away. The reminders are made again when the goal is reached, in place of when a round ended.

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
