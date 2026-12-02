## MODIFIED Requirements

### Requirement: Review tab start
The Review tab SHALL show Kai going through flashcards, one headline that says what is waiting as two numbers ("10 new words + 4 to review"; only one part when the other is zero), the deck the new words come from ("From “Your job interview”"), the Start button, and the line "After today’s words the next deck starts by itself." The numbers and the deck name come from the server. There is no plan band on this screen.

#### Scenario: Cards waiting
- **WHEN** the server says 10 new words and 4 to review from "Your job interview"
- **THEN** the headline says "10 new words + 4 to review" and the line under it names the deck

#### Scenario: Only reviews
- **WHEN** the server says 0 new words and 4 to review
- **THEN** the headline says "4 to review" and no deck line shows

#### Scenario: Nothing to review
- **WHEN** nothing is waiting and no word was reviewed today
- **THEN** the screen says "Nothing to review today"

#### Scenario: Error
- **WHEN** the round cannot be loaded
- **THEN** the screen says so and offers Try again

### Requirement: Swipes
A card SHALL be answered by a swipe or by the hint row under it: right = Got it, left = Hard, up = Too easy. The stamps say GOT IT with "BACK IN N DAYS" (N from the server), HARD with "GOES TO YOUR LOCK SCREEN", and TOO EASY with "A HARDER WORD COMES". The app sends `got_it`, `hard` or `too_easy` and never works out a level itself. A swipe never waits for the server.

#### Scenario: Easy
- **WHEN** the learner swipes a card right or taps Got it
- **THEN** the card leaves at once and `got_it` is sent for it

#### Scenario: Too easy
- **WHEN** the learner swipes a card up or taps Too easy
- **THEN** the card leaves and `too_easy` is sent for it

#### Scenario: Hard comes back
- **WHEN** the server answers a Hard swipe with `again`
- **THEN** a copy of the card joins the end of the round (V2 servers send it back tomorrow instead)

#### Scenario: Save fails
- **WHEN** a swipe cannot be saved after three tries
- **THEN** its card is the next card again and the screen says "Could not save. Try again."

### Requirement: Undo
Right after a card swipe or a quick-check answer, an Undo button SHALL show under the progress bar on the right. It takes back that one step: the server is asked first, then the item is the current one again. A check that comes back has no answer.

#### Scenario: Undo
- **WHEN** the learner swipes a card and taps Undo
- **THEN** that card is the current card again and Undo is gone

#### Scenario: Undo a quick-check answer
- **WHEN** the learner answers a quick check and taps Undo
- **THEN** the same check shows again with no option marked

#### Scenario: No swipe yet
- **WHEN** nothing was answered in this round yet
- **THEN** no Undo button shows

### Requirement: Done screen
When nothing is left today and the learner reviewed words today, the Review tab SHALL show "All cards done" with today's words and minutes, one level square per word, and the counts Got it / Hard / Too easy. When the server says more can be learned, a button "Learn 5 more words" asks the server for five more new words and opens the round with them.

#### Scenario: After a round
- **WHEN** the learner finished today's round
- **THEN** the screen shows "All cards done", the numbers and the counts Got it / Hard / Too easy

#### Scenario: Nothing today
- **WHEN** nothing was reviewed today and nothing is waiting
- **THEN** the done screen does not show

#### Scenario: Learn 5 more
- **WHEN** the learner taps "Learn 5 more words"
- **THEN** the server is asked for 5 more and the round opens with them

#### Scenario: No more to learn
- **WHEN** the server says no more can be learned
- **THEN** the button does not show

### Requirement: End of a round
When the last item is answered and every answer is saved, the round SHALL close. In the tab, the tab shows what is true now. The very first round (full screen) marks the first round as done and opens the Review tab; the hard-words, trial and paywall screens no longer follow it.

#### Scenario: First round
- **WHEN** the learner answers the last item of the first round
- **THEN** the first round is marked done and the Review tab opens

#### Scenario: Later rounds
- **WHEN** a round inside the tab ends
- **THEN** the tab loads again and shows what is true now

## ADDED Requirements

### Requirement: Quick checks
A round SHALL be a list of items; an item is a card or a quick check. Fill the gap shows a sentence with a blank and 2 options, with no picture and without the word. Pick the meaning shows the word and 3 options. The answer or the skip is sent to the server. Kai says nothing. A check counts in "N words left" like a card.

#### Scenario: Right answer
- **WHEN** the learner taps the right option
- **THEN** it turns green, the answer is sent, and the next item comes

#### Scenario: Wrong answer
- **WHEN** the learner taps a wrong option
- **THEN** it turns red, the right one turns green, the answer is sent, and a tap goes on (a right answer goes on by itself)

#### Scenario: Skip
- **WHEN** the learner swipes a check in any direction
- **THEN** the stamp says SKIP, the check leaves, a skip (no choice) is sent, and the word shows as a normal card (no Undo for a skip)

### Requirement: Widget setup card
While the server says the widget card is open, Review home SHALL show a green card on top: "Put your hard words on your lock screen", "It takes 1 minute.", a button "Set up the widget" that opens the widget how-to screen, and an X. The X hides the card at once and tells the server, so it stays closed.

#### Scenario: Close the card
- **WHEN** the learner taps the X
- **THEN** the card is gone and the server is told

### Requirement: First-round tutorial
When the round is opened with the `tutorial` flag, a dark panel on the bottom third SHALL teach five steps on the first card: tap the card, swipe left (Hard), swipe right (Got it), swipe up (Too easy), tap Undo. Each step waits for its move; every other move is off. The practice moves are not sent to the server.

#### Scenario: A step starts
- **WHEN** a step starts
- **THEN** its text types in, the phone vibrates shortly, and a moving hint shows the move (in step 5 a green ring is around Undo)

#### Scenario: Everything else is off
- **WHEN** the tutorial runs
- **THEN** the hint row and "Make a sentence" cannot be used

#### Scenario: A wrong move
- **WHEN** step 2 waits for a swipe left and the learner swipes right
- **THEN** the card goes back to its place and the step stays

#### Scenario: The word is not lost
- **WHEN** the learner finishes the five steps
- **THEN** nothing was sent to the server and the first card is the current card
