# review/mobile Specification

## Purpose
The Review tab, the card round, and the one-time screens after the very first round.

## Requirements

### Requirement: Review tab start
The Review tab SHALL load today's round and the summary and show: with cards, live Kai, Kai going through flashcards (state `reviewing`), "N cards due today" (or "1 card due today"), only the time under it ("~M min") and the button "Let’s start" right under the text (changed 2026-11-25); with no cards, the done screen; while loading, a quiet loading line; on error, a message and "Try again". Nothing is locked.

#### Scenario: Cards waiting
- **WHEN** the server lists 20 cards and the name is Maya
- **THEN** "20 cards due today", "~5 min" and "Let’s start" show

#### Scenario: Nothing to review
- **WHEN** the server lists no cards
- **THEN** the done screen shows and there is no start button

#### Scenario: Error
- **WHEN** the round cannot be loaded
- **THEN** "Could not load your cards." and "Try again" show

### Requirement: Card round
A round SHALL show one card at a time: a progress bar, "N words left", the deck name, and the card. The tab bar stays visible, except in the very first round on this install. The front shows the level square, the word, a speaker button and "TAP TO FLIP"; a tap flips the card. The back shows the word with a speaker button, the translation, the example with the word in green, its translation and a "Use it" button with a mic icon. Under the card: "HARD", "KNOW IT", "EASY".

#### Scenario: Flip
- **WHEN** the user taps the card
- **THEN** the translation and the example show

#### Scenario: Speaker
- **WHEN** the user taps the speaker button on the front or on the back
- **THEN** the word's sound from the server plays (never the phone's own voice, Hamid 2026-12-14)

#### Scenario: A word with no sound yet
- **WHEN** the card has no sound file yet and the user taps its speaker
- **THEN** the speaker shows a small spinner, the app asks the server for the sound, and the word plays when it comes

#### Scenario: No sound can be made
- **WHEN** the server cannot make the word's sound
- **THEN** the speaker is faded ("no sound"), nothing else is said, and a new tap asks again

#### Scenario: Leaving a round
- **WHEN** the user taps another tab during a round and comes back
- **THEN** the round goes on at the same card, with the progress bar where it was (changed 2026-11-25); words made meanwhile join at the end

#### Scenario: First round
- **WHEN** the user is in their very first round
- **THEN** the tab bar is hidden

### Requirement: Swipes
Swiping right or tapping EASY, swiping left or tapping HARD, and swiping up or tapping KNOW IT SHALL send that swipe to the server, show its stamp for a moment ("BACK IN N DAYS", "GOES TO YOUR LOCK SCREEN", "WON’T SHOW AGAIN") and move to the next card. When the server answers `again`, the card is added once at the end of the round. If the server cannot be reached, the card stays and "Could not save. Try again." shows. The app sends the phone's time zone with every call.

#### Scenario: Easy
- **WHEN** the user taps EASY on the first of 10 new cards and the server answers back in 3 days
- **THEN** the stamp reads "EASY" and "BACK IN 3 DAYS", then the next card shows with "9 words left"

#### Scenario: Hard comes back
- **WHEN** the user taps HARD on the first of 10 cards and the server answers `again`
- **THEN** the next card shows with "10 words left" and the hard card is the last card of the round

#### Scenario: Save fails
- **WHEN** the server cannot be reached
- **THEN** the same card stays and the message shows

### Requirement: Hard words screen
The screen "Hard words go to your lock screen" SHALL show a phone with the lock screen widget as designed in Figma (the word, its meaning, five squares with the first one filled), Kai, the line "Hold your lock screen, tap Customize, then add Lockwords.", and the list "YOUR HARD WORDS · N" from the server (hidden when there are none or the list cannot be loaded), and a Continue button.

#### Scenario: With hard words
- **WHEN** the server lists 2 hard words
- **THEN** "YOUR HARD WORDS · 2" and both words with their translations show, and the phone shows the first one as the widget would

#### Scenario: No hard words
- **WHEN** the learner has no hard words
- **THEN** the phone shows a word of the round just finished and no list

### Requirement: Undo
After a swipe the round SHALL show an "Undo" button until the next swipe. Tapping it asks the server to take the swipe back and shows that card again, front side. A Hard card that was added to the end of the round is removed from the end. If the server refuses or cannot be reached, nothing changes and the button goes away.

#### Scenario: Undo
- **WHEN** the user swipes "la propina" I know it and taps Undo
- **THEN** "la propina" shows again and "N words left" is what it was before the swipe

#### Scenario: No swipe yet
- **WHEN** a round has just started
- **THEN** there is no Undo button

### Requirement: Done screen
When today's round is empty and the user swiped at least one word today, the Review tab SHALL show Kai celebrating, "All cards done", "You reviewed every word due today. New reviews will be ready tomorrow.", "N words · M minutes", a chain of level squares (one per word) and the counts "N EASY", "N HARD", "N KNOW IT". With nothing swiped today it shows "Nothing to review today" and "New words from Kai show up here."

#### Scenario: After a round
- **WHEN** the summary says 20 words, 9 minutes, 12 easy, 5 hard, 3 known
- **THEN** "All cards done", "20 words · 9 minutes", 20 squares, "12 EASY", "5 HARD" and "3 KNOW IT" show

#### Scenario: Nothing today
- **WHEN** the round is empty and nothing was swiped today
- **THEN** "Nothing to review today" shows

### Requirement: Use it only when offered
The card back SHALL show the "Use it" button only when the server marks the card with `canUseIt`.

#### Scenario: Offered
- **WHEN** a card with `canUseIt` true is flipped
- **THEN** the "Use it" button shows

#### Scenario: Not offered
- **WHEN** a card with `canUseIt` false is flipped
- **THEN** there is no "Use it" button

### Requirement: Meaning on the card back
The card back SHALL show the translation in the learner's own language at every level (Hamid, 2026-12-23), also when an older server sends a `meaning`.

#### Scenario: Card with a meaning
- **WHEN** a card with the meaning "El sabor que alguien le da a la comida." is flipped
- **THEN** that meaning shows and the translation does not

#### Scenario: Card without a meaning
- **WHEN** a card with no meaning is flipped
- **THEN** the translation shows

### Requirement: A round that starts with a chosen word
When the app is opened with the address `lockwords://review?first=<id>`, the Review tab SHALL skip its start screen and show the round from `GET /v1/review?first=<id>`. A card with `lookOnly` shows "Next" in place of the three swipe buttons and cannot be swiped; "Next" goes to the next card. If a round is already open, the chosen word is put on top of it.

#### Scenario: From the widget
- **WHEN** the app opens with `lockwords://review?first=<id of "la cuenta">`
- **THEN** the round shows "la cuenta" on top with no start screen

#### Scenario: Look card
- **WHEN** the first card has `lookOnly`
- **THEN** it can be flipped, the speaker and Use it work, "Next" shows, and a swipe does nothing

### Requirement: The practice clock
The top row of the practice screen SHALL show, on the left, a small round clock and, next to it, a clock that counts up from 0:00 to the day's minimum (for example 4:00). There SHALL be no progress bar and never a countdown. The circle is full and the clock stops at the goal. The streak flame stays at the right of the row. The clock is also read aloud as "2 of 4 minutes".

#### Scenario: Halfway
- **WHEN** a learner with at least 4 minutes a day has practiced 2 minutes today
- **THEN** the clock shows 2:00 and the circle is half full, clockwise from the top

#### Scenario: The look (Hamid, 2026-12-13)
- **WHEN** the clock shows 1:00 of 4:00
- **THEN** it is an outlined circle with a disc inside that has filled clockwise from 12 o'clock to 3 o'clock

#### Scenario: No progress bar
- **WHEN** the practice screen shows a card
- **THEN** there is no progress bar and no "N words left"

#### Scenario: Screen reader
- **WHEN** a screen reader reads the clock at 1:30 of 4:00
- **THEN** it says "1 of 4 minutes"

### Requirement: Active time only
The clock SHALL count every second while the app is in front, onboarding is done and the learner was active in the last 30 seconds, on any screen (Hamid, 2026-12-23). A touch, a drag or scroll, typing or speaking to Kai is activity. A longer pause counts as 30 seconds; a picture or a sound that loads never stops it; the next touch starts the clock again. It never goes down. Time counts to the review day it was spent on, so the clock starts again at 0:00 after 04:00, also while it runs.

#### Scenario: The app goes to the background
- **WHEN** the clock shows 1:10 and the learner leaves the app for 5 minutes
- **THEN** the clock shows 1:10 when they come back

#### Scenario: No touch
- **WHEN** the learner looks at a card for 45 seconds without a touch, then swipes
- **THEN** 30 seconds of that time count, the clock stood still after them, and it runs again from the swipe

#### Scenario: Another tab
- **WHEN** the learner uses the My plan tab or the Kai tab for a minute, touching it every few seconds, and comes back
- **THEN** that minute counts

#### Scenario: The Practice tab loads again
- **WHEN** the clock runs and the Practice tab reads its kept numbers again
- **THEN** the clock keeps running and never shows less than before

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

#### Scenario: A word card shows once
- **WHEN** the next answer, asked ahead while swipes still save, holds a card already swiped in this stream
- **THEN** that card is left out; the only repeat is the copy of a first Hard at the end, and a card of the stream comes again only when the server has nothing new after the saves (Hamid, 2026-12-14)

#### Scenario: Undo of a first Hard
- **WHEN** the learner undoes a first Hard swipe after more items joined behind its copy
- **THEN** exactly that copy is taken out, and the items after it stay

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
When words were planted in this session, the next end card SHALL say "You planted N new words" and, under it, "You learned N new words today." (plural forms). The big picture on top SHALL play the garden's `plant` clip and rest on the seed. The content SHALL start at the top of the card. Words swiped Too easy are not planted. With none planted, this card is left out.

#### Scenario: Three new words
- **WHEN** the session planted "harvest", "mild" and "rent"
- **THEN** the card says "You planted 3 new words", "You learned 3 new words today.", and shows three chips

#### Scenario: One word
- **WHEN** the session planted one word
- **THEN** the card says "You planted 1 new word" and its one chip sits under the line, near the top of the card

#### Scenario: Only reviews
- **WHEN** the session planted no word
- **THEN** no planted card shows

### Requirement: Word chips on the end cards
The planted and the watered card SHALL list their words as chips side by side that wrap: each chip holds the word's small `WordPlant`, then the word. A card SHALL list at most 12 words; with more, one last chip says "+N more". The title still counts every word.

#### Scenario: Eight words
- **WHEN** the session planted 8 words
- **THEN** 8 chips show, each with a small plant and its word

#### Scenario: Thirty words
- **WHEN** the session planted 30 words
- **THEN** the title says 30, 12 chips show, and a 13th chip says "+18 more"

### Requirement: Watered words card
When planted words were practiced in this session, the next end card SHALL say "You watered N words" and, under it, "You reviewed them at the right time, before you forgot them." (singular: "it"). Each chip's `WordPlant` SHALL show that word's own stage and play its one event once, as `gardenEvent` picks it. The big picture on top SHALL play the watering animation of the garden spec. With none watered, this card is left out.

#### Scenario: One grew, one stepped back
- **WHEN** "bold" went from sprout to young plant and "cozy" was swiped Hard from bud
- **THEN** "bold" plays `grow` and ends on a young plant, and "cozy" plays `back` and ends on a sprout

#### Scenario: A practice answer
- **WHEN** a planted word was only answered in a quick check this session
- **THEN** it is in the list with a water event at its stage

### Requirement: The end cards count the whole session
The planted and watered words SHALL come from the session's log, and the log SHALL live as long as the session. After a new start of the app in the middle of a session the log kept on the phone SHALL be the session's log again, whatever stack opens. "Practice more" and a new review day SHALL start an empty log. A new word that a save planted SHALL stay planted whatever a later answer of the same word carries.

#### Scenario: The app was closed in the middle of a session
- **WHEN** the learner planted 7 words, the app was closed and opened again the same review day, the server sent other cards, and one more word was planted before the goal
- **THEN** the planted card says "You planted 8 new words"

#### Scenario: The first read fails
- **WHEN** the app starts again in the middle of a session and the first read of the server fails, then the next one works
- **THEN** the words planted before the new start still count

#### Scenario: Opened by a widget tap
- **WHEN** the app is opened in the middle of a session by a tap on a widget word or the reminder
- **THEN** the tapped word is the first card and the words planted before it still count

#### Scenario: A new word and its quick check
- **WHEN** a new word was swiped Got it and then answered in a quick check that came with the same server answer
- **THEN** the word is on the planted card

### Requirement: Practice more page
After the end cards the practice screen SHALL show a page (not a card) with Kai (the 2.2 `cheer` state, then idle), "Great work, <name>!", "Want to keep going?", one big button "Practice for N more minutes" and a quiet link "I'm done for today". The page shows no counts. The button starts a new session of N minutes: the clock starts at 0:00 again, and the items that waited come first.

#### Scenario: More
- **WHEN** the learner taps "Practice for 3 more minutes"
- **THEN** a card shows and the clock shows 0:00 of 3:00

#### Scenario: No name
- **WHEN** the learner's name is not known
- **THEN** the title is "Great work!"

#### Scenario: Coming back later the same day
- **WHEN** the learner opens the practice tab again after the goal, without choosing
- **THEN** the practice more page shows

### Requirement: The learner picks the extra minutes
Under the button the practice more page SHALL ask "How much time do you have?" with three choices: 2 · 4 · 6 minutes, starting on 4. A tap SHALL change the button's number and be kept on the phone (`lockwords.moreMinutes`, in `SECURE_KEYS`); the page SHALL start on the kept pick next time. The pick is this session's length only: it SHALL NOT change the daily minimum, the promise line or the reminder texts.

#### Scenario: A longer pick
- **WHEN** a learner with a daily minimum of 2 minutes taps "4 min" and then the button
- **THEN** the session ends at 4:00 with "You did 4 more minutes!", and the daily minimum is still 2 minutes

#### Scenario: Remembered
- **WHEN** the learner picked 4 minutes yesterday and reaches the practice more page today
- **THEN** the button says "Practice for 4 more minutes" and "4 min" is the chosen one

#### Scenario: Delete account
- **WHEN** the learner deletes the account and a new learner reaches the page
- **THEN** it starts on 4

#### Scenario: A start from another place
- **WHEN** a session is started with no pick (the done page's "Practice more", the My plan tab's Practice button)
- **THEN** it is as long as the learner's last pick, or 4 minutes with none

### Requirement: Done for today
"I'm done for today" SHALL show a calm page: Kai awake and happy (never the sleeping pose), "See you tomorrow!", the day's numbers (the next requirement) and a quiet "Practice more" link that starts a session. The practice tab shows this page for the rest of the review day. The next review day starts a new session at 0:00.

#### Scenario: Stop
- **WHEN** the learner taps "I'm done for today"
- **THEN** "See you tomorrow!" shows with Kai awake and today's numbers

#### Scenario: The next day
- **WHEN** the learner opens the practice tab after 04:00 the next day
- **THEN** a card shows and the clock shows 0:00

### Requirement: The day's numbers on the done page
The done page SHALL show the day's planted and watered numbers at about 32 pt, with "words planted" and "words watered" under them, never a 0. Each stands under a small garden picture that plays once and then rests: planted plays the `plant` clip and rests on the seed; watered plays the watering animation once and rests on the flower.

#### Scenario: Planted shows a seed
- **WHEN** the done page shows 12 words planted
- **THEN** the picture over the 12 ends on a seed in the pot, never the empty pot

#### Scenario: Nothing planted
- **WHEN** the learner watered 5 words and planted none today
- **THEN** only "5" and "words watered" show

### Requirement: Only the 2.2 garden and Kai move here
The end cards, the practice more page and the done page SHALL use only the 2.2 garden (`WordPlant` and its clips) and the 2.2 Kai states for pictures and motion. They SHALL NOT use the seed, drop or watering-can moves of PR #358. A picture that 2.2 does not have shows a 2.2 still in its place until Hamid adds it.

#### Scenario: The done page
- **WHEN** the done page shows 3 planted and 5 watered
- **THEN** the pictures over the numbers are made from the 2.2 garden clips, and no watering can or drop is drawn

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

### Requirement: The word info line on the card back
The back of a word card SHALL show one line of plain gray text at its bottom, left of the Kai button, made from the card's `info` codes: part of speech, register, the word's level, split by a middle dot. At most 3 parts, one line, not a button. A special fact SHALL take the place of the register; "rude" stays. The words are app texts in the app's language; the level code is shown as it is. The card opened from a deck page SHALL show the same line.

#### Scenario: The usual three
- **WHEN** a card has `info` noun, everyday, B1
- **THEN** its back shows "noun · everyday · B1"

#### Scenario: A special fact
- **WHEN** a card has `info` verb, everyday, the fact irregular, A2
- **THEN** its back shows "verb · irregular · A2"

#### Scenario: No info
- **WHEN** a card has no `info` (an older word, an older server)
- **THEN** its back shows no line and is as before

#### Scenario: A code the app does not know
- **WHEN** a card's `info` has a code this build has no text for
- **THEN** that part is left out of the line

### Requirement: The gap sentence's translation for low levels
A fill-the-gap check that has a `translation` SHALL show it under the sentence, in a smaller font, with its gap. After the answer the gap of both lines SHALL be filled: the sentence with the right option, the translation with `translationAnswer`. A check with no `translation` SHALL look as before. The server sends the translation only to learners at A0 and A1; the app never decides it by level.

#### Scenario: A1 learner
- **WHEN** a gap check has the translation "Bebo ______ cada mañana." and the answer "agua"
- **THEN** the translation is under the sentence with its gap, and after the answer it reads "Bebo agua cada mañana."

#### Scenario: No translation
- **WHEN** a gap check has no translation
- **THEN** only the sentence shows

