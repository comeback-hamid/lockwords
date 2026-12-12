## ADDED Requirements

### Requirement: The practice clock
The top row of the practice screen SHALL show, on the left, a small circle that fills clockwise and, next to it, a clock that counts up from 0:00 to the day's minimum (for example 4:00). There SHALL be no progress bar and never a countdown. The circle is full and the clock stops at the goal. The streak flame stays at the right of the row. The clock is also read aloud as "2 of 4 minutes".

#### Scenario: Halfway
- **WHEN** a learner with at least 4 minutes a day has practiced 2 minutes today
- **THEN** the clock shows 2:00 and the circle is half full, clockwise from the top

#### Scenario: No progress bar
- **WHEN** the practice screen shows a card
- **THEN** there is no progress bar and no "N words left"

#### Scenario: Screen reader
- **WHEN** a screen reader reads the clock at 1:30 of 4:00
- **THEN** it says "1 of 4 minutes"

### Requirement: Active time only
The clock SHALL count only while the practice screen is on screen, the app is in front, and the learner touched the screen in the last 20 seconds. A longer gap counts as 20 seconds. Kai's tab and Make a sentence in the Kai tab do not count. Time spent counts to the review day it was spent on, so the clock starts again at 0:00 after 04:00.

#### Scenario: The app goes to the background
- **WHEN** the clock shows 1:10 and the learner leaves the app for 5 minutes
- **THEN** the clock shows 1:10 when they come back

#### Scenario: No touch
- **WHEN** the learner looks at a card for 45 seconds without a touch, then swipes
- **THEN** 20 seconds of that time count, and the clock stood still after them

#### Scenario: Another tab
- **WHEN** the learner opens the Decks tab for a minute and comes back
- **THEN** that minute does not count

### Requirement: The practice time is kept and sent
The app SHALL keep today's active seconds on the phone and send them to the server (`POST /v1/review/practice-time`) every 30 seconds while the clock runs, when the app leaves the front, and when the goal is reached. On start it SHALL take the larger of the phone's number and the server's `practiceSeconds`. A send that fails is sent again later and never shows an error.

#### Scenario: A restart
- **WHEN** the app is closed at 2:40 and opened again the same review day
- **THEN** the clock shows 2:40

#### Scenario: No connection
- **WHEN** the server cannot be reached while the learner practices
- **THEN** the clock goes on, and the seconds are sent when the server can be reached

### Requirement: Cards with no rounds
The practice screen SHALL show the server's items one after another in the server's order, with no round card and no cut into rounds. When the items of one answer run low, the app SHALL ask for the next ones (`POST /v1/review/next`) ahead, so the next card shows with no wait. A word tapped on the widget or in a notification comes first.

#### Scenario: The end of one answer
- **WHEN** the learner swipes the last item of today's first answer before the goal
- **THEN** the first item of the next answer shows at once, with no round card

#### Scenario: Nothing to practice yet
- **WHEN** the server has nothing more and new words are still being made
- **THEN** the screen says "Kai is making your next words. Come back in a little while.", the clock stops, and the time so far stays

#### Scenario: Loading fails
- **WHEN** the next items cannot be loaded
- **THEN** the screen says it could not load and has Try again, and the clock stops

### Requirement: Time is up mid-card
When the goal is reached while a card or a quick check is on screen, the app SHALL let the learner finish it. The end cards come after that swipe or answer. Items that were not shown wait for the next session the same review day.

#### Scenario: The goal on the back of a card
- **WHEN** the clock reaches 4:00 while the learner reads the back of a card
- **THEN** the card stays, and the celebration card comes after its swipe

#### Scenario: Undo after the goal
- **WHEN** the learner taps Undo on the first end card
- **THEN** nothing is undone: the end cards have no Undo

### Requirement: Celebration card
The first end card SHALL show Kai in the 2.2 `celebrate` state, the title "You made it!", the line "At least 4 minutes, done. Promise kept." (the learner's minutes), the streak (flame and "N days in a row") and confetti with its sound. On the day's first goal the streak number counts up by one. "Swipe to continue" is under the card; a swipe in any direction or a tap goes on.

#### Scenario: Day 6
- **WHEN** a learner with a 5-day streak reaches the goal
- **THEN** the card shows "You made it!", "At least 4 minutes, done. Promise kept." and the flame counting from 5 to 6

#### Scenario: Four more minutes reached
- **WHEN** the learner reaches the goal again after "Practice for 4 more minutes"
- **THEN** the card says "You did 4 more minutes!" with Kai in `cheer`, the streak shows with no count-up, and the confetti is the normal one

#### Scenario: The streak cannot be read
- **WHEN** the server does not answer in 1.5 seconds
- **THEN** the card shows the streak the phone knows plus one on the day's first goal, or no streak line when it knows none

### Requirement: Planted words card
When words were planted in this session, the next end card SHALL say "You planted N words" over a big 2.2 `WordPlant` that plays `plant`, and list those words under it, each with a 32 pt `WordPlant` that plays `plant` once. Words swiped Too easy are not planted. With none planted, this card is left out.

#### Scenario: Three new words
- **WHEN** the session planted "harvest", "mild" and "rent"
- **THEN** the card says "You planted 3 words" and lists the three words

#### Scenario: Only reviews
- **WHEN** the session planted no word
- **THEN** no planted card shows

### Requirement: Watered words card
When planted words were practiced in this session, the next end card SHALL say "You watered N words" and list them. Each word has a 32 pt 2.2 `WordPlant` that plays its one event once: `water`, `grow` or `back`, as `gardenEvent` of `b20-garden-animations` picks it. The card's big picture is a `WordPlant` that plays `water`. With none watered, this card is left out.

#### Scenario: One grew, one stepped back
- **WHEN** "bold" went from sprout to young plant and "cozy" was swiped Hard from bud
- **THEN** "bold" plays `grow` and ends on a young plant, and "cozy" plays `back` and ends on a sprout

#### Scenario: A practice answer
- **WHEN** a planted word was only answered in a quick check this session
- **THEN** it is in the list with a water event at its stage

### Requirement: Practice more page
After the end cards the practice screen SHALL show a page (not a card) with Kai (the 2.2 `cheer` state, then idle), one big button "Practice for 4 more minutes" (the learner's minutes) and, under it, a quiet link "I'm done for today". The page shows no counts. The button starts a new session: the clock starts at 0:00 again, and the items that waited come first.

#### Scenario: More
- **WHEN** the learner taps "Practice for 4 more minutes"
- **THEN** a card shows and the clock shows 0:00 of 4:00

#### Scenario: Coming back later the same day
- **WHEN** the learner opens the practice tab again after the goal, without choosing
- **THEN** the practice more page shows

### Requirement: Done for today
"I'm done for today" SHALL show a calm page: Kai in the 2.2 `goodnight` state, "See you tomorrow", the day's planted and watered numbers (never a 0), each over a big 2.2 `WordPlant` (a seed that plays `plant`, a sprout that plays `water`), with no other pictures, and a quiet "Practice more" link that starts a session as the big button does. The practice tab shows this page for the rest of the review day. The next review day starts a new session at 0:00.

#### Scenario: Stop
- **WHEN** the learner taps "I'm done for today"
- **THEN** "See you tomorrow" shows with today's numbers

#### Scenario: The next day
- **WHEN** the learner opens the practice tab after 04:00 the next day
- **THEN** a card shows and the clock shows 0:00

### Requirement: Only the 2.2 garden and Kai move here
The end cards, the practice more page and the done page SHALL use only the 2.2 garden (`WordPlant` and its clips) and the 2.2 Kai states for pictures and motion. They SHALL NOT use the seed, drop or watering-can moves of PR #358. A picture that 2.2 does not have shows a 2.2 still in its place until Hamid adds it.

#### Scenario: The done page
- **WHEN** the done page shows 3 planted and 5 watered
- **THEN** the pictures over the numbers are 2.2 `WordPlant`s, and no watering can or drop is drawn

#### Scenario: Reduce Motion
- **WHEN** Reduce Motion is on and an end card shows
- **THEN** every plant shows its saved still at once, as the 2.2 garden says

### Requirement: Round-end parts move after the goal
What came after a round card SHALL come after the end cards, before the practice more page, in this order: Kai's unread message (the app opens the Kai tab, as before), then the widget setup card (once a day, while the widget is not set up). The rate prompt SHALL come about 3 seconds after the celebration card shows.

#### Scenario: Kai has a message
- **WHEN** the end cards are swiped and Kai has an unread message
- **THEN** the Kai tab opens with the message, and back on the practice tab the widget card or the practice more page shows

#### Scenario: Rate prompt
- **WHEN** the learner reached the goal on 3 different review days, not today's install day, and this session was at least 60 % good of at least 5 words and answers
- **THEN** about 3 seconds after the celebration card the app asks the phone for its rating prompt, with the limits of before

#### Scenario: Swiped on fast
- **WHEN** the learner swipes the celebration card before the 3 seconds
- **THEN** the app does not ask

### Requirement: The first practice is a session
The first practice after onboarding SHALL be a timed session like every other, full screen, with the clock and the tutorial on its first card. When its first items run out before the goal, the next items follow. On the first goal the celebration card SHALL be the Day 1 card: "Day 1 done!", the line "At least 4 minutes, done. Promise kept.", and the flame counting from 0 to 1. After the end cards the tabs show with the practice more page.

#### Scenario: Day one
- **WHEN** a new learner with 4 minutes finishes the first 10 items in 3 minutes
- **THEN** the next items show, and at 4:00 the Day 1 card comes after the card on screen

#### Scenario: The app is closed during the first session
- **WHEN** the learner closes the app at 2:00 of the first session and opens it again
- **THEN** the first session opens full screen at 2:00

## REMOVED Requirements

### Requirement: End of a round
**Reason**: Hamid (build 20): rounds of 10 feel endless. The learner no longer sees rounds; the session ends when the daily minutes are reached.
**Migration**: The end cards, the practice more page and "Done for today" in this change. The server's rounds stay as internal answers.

### Requirement: Streak card
**Reason**: The streak shows on the celebration card after the goal; there is no streak card in the middle of practice.
**Migration**: "Celebration card" in this change.
