## ADDED Requirements

### Requirement: Intro cards
A fresh install SHALL open on four intro cards with dots: Kai says welcome, your words on your lock screen, decks made for you, review by swiping. The learner moves by swiping or with Next; the button of the last card says "Get started" and opens O1. Card 4 SHALL show a flashcard that moves in a loop: right with "GOT IT · LESS REVIEW", back, left with "HARD · MORE REVIEW · ON YOUR LOCK SCREEN". With Reduce Motion the card stands still.

#### Scenario: Next to the end
- **WHEN** the learner taps Next three times and then "Get started"
- **THEN** the first question (O1) opens

### Requirement: Which exam
The goal list SHALL have the row "Pass an exam". Picking it SHALL open "Which exam?" (IELTS, TOEFL, GRE, Cambridge, Other) before the words a day. The exam is saved only with that goal.

#### Scenario: Another goal
- **WHEN** the learner picks Work
- **THEN** "How many new words a day?" opens

### Requirement: Words a day
"How many new words a day?" SHALL offer 5, 10 and 15, with 10 picked. Continue SHALL save the whole profile (no interests) and open the Kai chat. A failed save stays on the page with a message.

#### Scenario: Saved
- **WHEN** the learner picks 15 and taps Continue
- **THEN** the profile is saved with `wordsPerDay: 15` and the chat opens

### Requirement: Kai's questions in the chat
After the name the chat SHALL show Kai's questions from `POST /v1/kai/onboarding`, one turn at a time, until Kai is done. An answer is typed or tapped. Tap options show only when the server sends them. When the server cannot answer, Kai SHALL ask its two built-in questions (the job, what to learn first), so the chat never stops.

#### Scenario: Done
- **WHEN** Kai says it is done
- **THEN** the answers are saved with `PUT /v1/profile/chat` and the plan is asked for

### Requirement: Translation switch in the onboarding chat
Kai SHALL speak the language being learned. The switch SHALL start on for Brand new and Beginner and off for every other level. With it on, each Kai line shows the learner's language under it and each tap option shows only in the learner's language; with it off, options show in the language being learned.

#### Scenario: A beginner
- **WHEN** a Beginner opens the chat
- **THEN** the switch is on and Kai's first line has the learner's language under it

### Requirement: Making the plan
The chat SHALL ask for the plan with `POST /v1/plan` and show the box "Making your plan" with the server's steps as they finish (`GET /v1/plan/status`, every second). From here the chat has no text box. A plan that fails, or a server that cannot be reached, SHALL show a kind line from Kai and "Try again", which asks again.

#### Scenario: Failed
- **WHEN** the status is `failed`
- **THEN** Kai says so and "Try again" shows; a tap asks for the plan again

### Requirement: The plan is ready
When the plan is ready the chat SHALL show the plan box: decks, words, words a day, the plan's sentence, the first deck with its picture and "Show the plan". Under the chat is only "Let's practice your first deck". "Show the plan" SHALL open a sheet with the plan, an X to close it and the same practice button.

#### Scenario: Practice
- **WHEN** the learner taps "Let's practice your first deck"
- **THEN** onboarding is finished and the first round opens full screen with the tutorial; if the round cannot be loaded, Review home opens

## REMOVED Requirements

### Requirement: O2 Welcome
**Reason**: The lock screen page is intro card 2 now.
**Migration**: None.

### Requirement: O9 Interests
**Reason**: V2 does not ask for interests (`docs/product.md` 7.1).
**Migration**: The profile is saved with an empty list.

### Requirement: O9 five picked
**Reason**: The interests page is gone.
**Migration**: None.

### Requirement: O10b Chat language
**Reason**: Kai chats in the language being learned, with the translation switch.
**Migration**: None.

### Requirement: O10c What Kai does, pick your words
**Reason**: The intro cards say what the app does; the plan replaces the first deck.
**Migration**: None.

### Requirement: O10d Deck card and Generate
**Reason**: The plan replaces the first deck.
**Migration**: None.

### Requirement: O10e Making the deck
**Reason**: Replaced by "Making the plan".
**Migration**: None.

### Requirement: O10f Deck ready
**Reason**: Replaced by "The plan is ready".
**Migration**: None.
