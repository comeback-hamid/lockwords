# garden/mobile Specification

## Purpose
How a word's plant looks on every screen of the app, and how one practice event (plant, water, grow, step back) animates it, following the Lockwords 2.2 garden handoff.

## Requirements

### Requirement: A word's plant is the 2.2 still
Every place that shows a word's stage SHALL draw the 2.2 garden still for that stage: a plant in a terracotta pot on a cream circle. Stage 0 to 5 SHALL show seed, sprout, young plant, bud, flower and full bloom. A word not planted yet SHALL show the empty pot. The circle SHALL be the same cream in light and dark mode.

#### Scenario: A planted word at stage 2
- **WHEN** a deck page lists a planted word at stage 2
- **THEN** its row shows the young plant still in its pot on the cream circle

#### Scenario: A word not planted yet
- **WHEN** a deck page lists a word whose `planted` is false
- **THEN** its row shows the empty pot, and a screen reader hears the existing "not planted yet" name

#### Scenario: A new word in a practice session
- **WHEN** a word whose `planted` is false shows in a practice session (its card, its picture's stand-in, or the copy of a first Hard)
- **THEN** it shows the seed at least, never the empty pot (Hamid, 2026-12-14)

#### Scenario: A "Too easy" word
- **WHEN** a word is known (swiped Too easy)
- **THEN** it shows the full bloom still, as before

#### Scenario: Dark mode
- **WHEN** the phone is in dark mode
- **THEN** the plant's circle is the same cream as in light mode

#### Scenario: An older server
- **WHEN** the server sends no `planted` field for a word
- **THEN** the word shows the still of its stage (a seed for stage 0), as the app did before

### Requirement: The plant is 20 points or more
A word's plant SHALL be drawn at 20 points or more, with its whole circle. A row of many plants (a deck card in a chat, a deck's word strip) SHALL use 20 points per plant. Only a one-line row that does not fit MAY shrink its plants, never below 16 points, and keeps the circle.

#### Scenario: A deck card in a Kai chat
- **WHEN** a deck card shows one plant per word
- **THEN** each plant is 20 points with its circle

#### Scenario: A one-line row that does not fit
- **WHEN** a one-line row of 30 plants is wider than its space
- **THEN** the plants shrink, none below 16 points, each with its circle

### Requirement: One clip per practice event
The app SHALL pick at most one clip for a saved answer, from the word before the save and the save's answer. Not planted before and planted after SHALL be `plant`. The same stage SHALL be `water`. One stage up SHALL be `grow`. One stage down SHALL be `back`. A Too easy answer, a jump of more than one stage, or an unknown before state SHALL have no clip.

#### Scenario: First swipe on a new word
- **WHEN** a word with `planted` false is swiped Got it and the answer says `planted` true at stage 0
- **THEN** the event is `plant` from the empty pot to the seed

#### Scenario: A seed reviewed again today
- **WHEN** a seed planted today is swiped Got it and the answer keeps stage 0
- **THEN** the event is `water` on the seed

#### Scenario: A due seed is remembered
- **WHEN** a seed planted yesterday is swiped Got it and the answer says stage 1
- **THEN** the event is `grow` from seed to sprout

#### Scenario: Hard on a sprout
- **WHEN** a sprout is swiped Hard and the answer keeps stage 1
- **THEN** the event is `water` on the sprout

#### Scenario: Second miss in a row
- **WHEN** a young plant gets a wrong answer and the answer says stage 1
- **THEN** the event is `back` from young plant to sprout

#### Scenario: Too easy
- **WHEN** a word is swiped Too easy
- **THEN** there is no event and no clip

### Requirement: A clip plays once and ends on the saved stage
A plant given a fresh event SHALL play that event's clip once (plant 1.3 s, water 1.45 s, grow 1.6 s, back 1.05 s) and SHALL then show the still of the saved stage. A grow clip SHALL include the watering. A plant with no event SHALL show its still and SHALL never play a clip.

#### Scenario: Grow
- **WHEN** a plant gets a `grow` event from sprout and its saved stage is young plant
- **THEN** the sprout is watered, grows, and after 1.6 s the young plant still stays

#### Scenario: A row scrolls away and back
- **WHEN** a row that played a clip leaves the screen and comes back
- **THEN** it shows the still and does not play the clip again

#### Scenario: A second event on the same plant
- **WHEN** a new event comes while a clip still plays
- **THEN** the new clip starts from its beginning in place of the old one

#### Scenario: An event that does not fit the stage
- **WHEN** an event's source and the saved stage match no clip (for example `grow` from seed with a saved bloom)
- **THEN** the plant shows the saved stage's still at once

### Requirement: Reduce Motion shows the still
With Reduce Motion on, a plant SHALL show the saved stage's still at once for every event, with no clip. A Reduce Motion change during a clip SHALL end the clip and show the still.

#### Scenario: Reduce Motion and a grow event
- **WHEN** Reduce Motion is on and a sprout gets a `grow` event to young plant
- **THEN** the young plant still shows at once

### Requirement: The plant has no sound or tap of its own
A plant's clip SHALL play pictures only. The sound and tap of a swipe or answer stay with the round, so the learner never gets the same feedback twice.

#### Scenario: A grow clip in the round
- **WHEN** the round's grow note plays a grow clip
- **THEN** no extra sound or tap plays for it

### Requirement: The round's grow note plays the grow clip
When a save answers with one stage up for a planted word, the round's note over the bottom of the card stack SHALL play the `grow` clip at 32 points next to "<word> grew", for the clip's length plus its fades. It SHALL never take a touch, and a screen reader SHALL hear it once.

#### Scenario: A word grows in the round
- **WHEN** a seed planted yesterday is swiped Got it and the answer says stage 1
- **THEN** the note shows the seed growing into a sprout next to "<word> grew", then leaves

#### Scenario: No growth
- **WHEN** the answer keeps the stage
- **THEN** no grow note shows

### Requirement: Event plants for the end-of-practice cards
The shared plant SHALL accept an event and a size so that a list of words (the end-of-practice cards of `b20-practice-minutes`) can show each word with its own clip side by side. Each word's clip SHALL play once when its row first shows.

#### Scenario: Planted words card
- **WHEN** the card "you planted these words" lists 3 words
- **THEN** each word shows the `plant` clip once, then the seed still

#### Scenario: Watered words card
- **WHEN** the card "you watered these words" lists a seed that stayed a seed and a sprout that grew
- **THEN** the seed plays `water` and the sprout plays `grow` to young plant, each next to its word

### Requirement: The widget shows the new stills
The lock screen and home screen widgets SHALL show the word's plant as the 2.2 still picture of its stage, in full color, and accented in the tinted look.

#### Scenario: Home widget
- **WHEN** the medium home widget shows a hard word at stage 3
- **THEN** the bud still in its pot on the cream circle sits next to the word

### Requirement: The day-end big pictures are 2.2 clips
The big "planted" and "watered" pictures of the day's end SHALL be the 2.2 garden at 96 points: "planted" SHALL play the `plant` clip and "watered" the sprout's `water` clip, each once when it shows, then hold its still. No other planting or watering drawing SHALL be used. With Reduce Motion on, the seed still and the sprout still SHALL show at once. A side with 0 is still left out.

#### Scenario: All done for today
- **WHEN** the learner planted 3 words and watered 7 today and the day's end shows
- **THEN** the empty pot gets its seed once next to "3 planted", the sprout is watered once next to "7 watered", and both then stay still

#### Scenario: No watering can
- **WHEN** any day-end or round-end card shows the watered side
- **THEN** it shows the 2.2 sprout being watered, never a watering can or a lone drop

#### Scenario: Reduce Motion
- **WHEN** Reduce Motion is on and the day's end shows both sides
- **THEN** the seed still and the sprout still show at once

### Requirement: The watering animation
The app SHALL have one watering animation made only from the garden's clips, joined in this order: `water-seed` once, then `grow-seed-sprout`, `grow-sprout-young`, `grow-young-bud`, `grow-bud-flower`. It ends on the flower, not on the full bloom, and has no watering can. It SHALL play at 1.5 times the clips' own speed. In a loop it SHALL hold the flower for about 0.9 seconds and start again. Played once it SHALL rest on the flower.

#### Scenario: One loop
- **WHEN** the watered words card shows for 7 seconds
- **THEN** the seed was watered once, grew to a flower in about 5.2 seconds, stayed about 0.9 seconds, and is a watered seed again

#### Scenario: Played once
- **WHEN** the done page shows the small watered picture
- **THEN** it plays the animation once and stays on the flower

### Requirement: Joined garden clips rest
A film of joined garden clips (the watering animation, the planting picture made of the `plant` clip) SHALL show its last still at once, with no motion, when Reduce Motion is on, in Jest, and in a dev build that holds Kai still for Maestro. A film played once SHALL switch to its last still when its time is over. A loop SHALL rest on its last still after about a minute.

#### Scenario: Reduce Motion
- **WHEN** Reduce Motion is on and the watered words card shows
- **THEN** the big picture is the flower, still

#### Scenario: A film that never ran
- **WHEN** the planting picture's animation does not run on a phone
- **THEN** after its time the picture is the seed still, never the empty pot

#### Scenario: A card left open
- **WHEN** the watered words card stays open for two minutes
- **THEN** the picture stands still on the flower
