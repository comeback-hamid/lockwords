# decks/mobile Specification

## Purpose
The deck page: a deck's words, and removing a word or the whole deck.

## Requirements

### Requirement: Remove a word on the deck page
The deck page SHALL show the hint "Swipe left on a word to remove it" above the words. Dragging a word row left shows a red **Delete** button. A tap on Delete removes the word from the list at once, lowers the word count in the heading, and tells the server. Only one row is open at a time. Each row also has the accessibility action "Delete".

#### Scenario: Delete a word
- **WHEN** the learner swipes "la cuenta" left and taps Delete
- **THEN** "la cuenta" is gone from the list and the heading says one word fewer

#### Scenario: The server fails
- **WHEN** the server call fails
- **THEN** the word is back in the list and the page says "Could not remove the word."

#### Scenario: Last word
- **WHEN** the learner removes the last word of a deck
- **THEN** the page says "No words in this deck."

### Requirement: Remove the deck
The deck page SHALL show **Remove deck** in the top bar once the deck is loaded. A tap opens a pop-up "Remove this deck?" with **Cancel** and **Remove**. After Remove the app tells the server, then goes back to where the learner came from (the tabs when there is nothing to go back to). If the call fails the learner stays on the page and sees "Could not remove the deck."

#### Scenario: Remove
- **WHEN** the learner taps Remove deck and then Remove
- **THEN** the deck is removed on the server and the app leaves the deck page

#### Scenario: Cancel
- **WHEN** the learner taps Remove deck and then Cancel
- **THEN** nothing is removed and the page stays

#### Scenario: The server fails
- **WHEN** the server call fails
- **THEN** the page stays and says "Could not remove the deck."

### Requirement: Deck numbers and filters
The deck page SHALL show, under the title, "N LEARNING · N HARD", a chain of level squares, and filter chips with counts: "All", "Hard", "New", "Mastered", and "Known" when the deck has known words. A chip shows only its words. A hard word has a red mark. Known words are listed only under "Known".

#### Scenario: Filter Hard
- **WHEN** a deck has 10 words, 2 of them hard, and the user taps "Hard 2"
- **THEN** only the 2 hard words are listed

#### Scenario: No known words
- **WHEN** no word of the deck is known
- **THEN** there is no "Known" chip

#### Scenario: Empty filter
- **WHEN** the user taps a chip with no words
- **THEN** "No words here." shows

### Requirement: Restore a known word
Under "Known", each word SHALL have a "Restore" button. It tells the server and the word goes back to the other lists. If the server cannot be reached the page says "Could not restore the word."

#### Scenario: Restore
- **WHEN** the user taps Restore on "la carta"
- **THEN** the server is told and "la carta" is listed under "All" again

#### Scenario: Restore fails
- **WHEN** the server cannot be reached
- **THEN** "Could not restore the word." shows and the word stays under "Known"

### Requirement: Review this deck
The deck page SHALL have a button "Review this deck". It loads today's round for this deck and opens the round. With no card to review it says "Nothing to review in this deck today." The round opened this way has a Close button that goes back.

#### Scenario: Cards to review
- **WHEN** the deck has 5 cards in today's round and the user taps "Review this deck"
- **THEN** the round opens with "5 words left"

#### Scenario: Nothing today
- **WHEN** the deck has no card in today's round
- **THEN** "Nothing to review in this deck today." shows

### Requirement: The tabs are My plan, Practice and Kai
The tab bar SHALL show three tabs, from left to right: **My plan** (the plan, before: Decks), **Practice** (the swipe rounds, before: Review) and **Kai**. Each name SHALL come from an i18n key and be shown in the app's language. The phone tab bar, the web bottom bar and the web side bar SHALL use the same names. Screen readers SHALL hear the same names.

#### Scenario: English tab names
- **WHEN** the app language is English and the tabs show
- **THEN** the tab labels read "My plan", "Practice", "Kai", in that order

#### Scenario: Another app language
- **WHEN** the app language is Persian
- **THEN** each tab label is the Persian text of its key, not the English one

#### Scenario: Web tab bar
- **WHEN** the web app shows its own tab bar or side bar
- **THEN** its tabs read "My plan", "Practice", "Kai" and a screen reader hears those names

### Requirement: Addresses stay the same
Renaming the tabs SHALL NOT change any address. The Practice tab SHALL still open at `/review` and `lockwords://review`, and My plan at `/decks`. The app SHALL still open on the Practice tab.

#### Scenario: Widget tap on an old widget
- **WHEN** the learner taps a widget that was set up before this change (`lockwords://review?first=<id>`)
- **THEN** the Practice tab opens with that word as the first card

#### Scenario: Reminder notification
- **WHEN** the learner taps a daily word reminder
- **THEN** the Practice tab opens on that word

### Requirement: Texts that name a tab use the new names
Every app text that names the Review or Decks tab SHALL use the new name: "Back to Practice" in the Kai tab, "Its words leave Practice" when a deck is removed, and "Swipe left in Practice" on the empty widget. Kai's lines and options from the server SHALL say "Practice", never "Review", when they mean the tab.

#### Scenario: Back from Kai's message
- **WHEN** Kai's message after a round is answered in the Kai tab
- **THEN** the option under Kai's reply reads "Back to Practice" and opens the Practice tab

#### Scenario: Removing a deck
- **WHEN** the learner removes a deck with 12 words in Edit
- **THEN** the dialog says "Its 12 words leave Practice. This cannot be undone."

#### Scenario: Empty widget
- **WHEN** the learner has no hard words
- **THEN** the widget says "No hard words · Swipe left in Practice"

#### Scenario: Kai's quiz option
- **WHEN** a chat quiz in the Kai tab ends
- **THEN** the option that leads to practice does not contain the word "Review"

### Requirement: A Practice button floats on My plan
My plan SHALL show a **Practice** button at the bottom while the plan is shown, above the iOS tab bar, on a panel in the page's colour that reaches down to the bottom of the screen, so no deck row shows through, beside or under the button. The list SHALL keep room so its last row scrolls fully above the panel. The button SHALL NOT show while the plan loads, fails to load, does not exist yet, or is in Edit mode.

#### Scenario: Plan shown
- **WHEN** My plan shows a plan
- **THEN** a "Practice" button is visible at the bottom, above the tab bar

#### Scenario: Last row not hidden
- **WHEN** the learner scrolls My plan to the end
- **THEN** the last deck row is fully visible above the button's panel

#### Scenario: A row behind the button
- **WHEN** the list is longer than the screen and a deck row is at the height of the button
- **THEN** that row ends at the top edge of the panel, and no part of it shows around or under the button

#### Scenario: Edit mode
- **WHEN** the learner taps Edit
- **THEN** the Practice button is hidden until they tap Done

#### Scenario: No plan, loading or error
- **WHEN** My plan shows "Loading", a load error, or the "Make my plan" screen
- **THEN** no Practice button shows

### Requirement: A Practice button floats on a deck page
A deck page SHALL show the same floating **Practice** button at the bottom, above the safe area, in every state of the deck (ready, being made, not prepared, empty). The word list SHALL keep enough room under its last word that it can scroll fully above the button. The button SHALL be hidden while a word's card is open over the page.

#### Scenario: Ready deck
- **WHEN** the learner opens a prepared deck
- **THEN** a "Practice" button is visible at the bottom of the page

#### Scenario: Deck not prepared
- **WHEN** the learner opens a deck that is not prepared yet
- **THEN** the "Practice" button is still visible

#### Scenario: Long deck
- **WHEN** a deck has 30 words and the learner scrolls to the end
- **THEN** the last word is fully visible above the button

#### Scenario: Card open
- **WHEN** the learner taps a word and its card opens
- **THEN** the Practice button is not visible until the card is closed

### Requirement: The Practice button opens the Practice tab and starts the practice
A tap on the Practice button SHALL open the Practice tab on a card the learner can flip, with the clock running. From the practice more page or the done page it SHALL start a new session at 0:00 with no further tap. A card already on screen and the end cards of a session SHALL stay. From a deck page it SHALL close that page; it SHALL NOT practice only that deck. Each tap SHALL send `practice_button_tapped` with `from` = `plan` or `deck`.

#### Scenario: From My plan
- **WHEN** the learner taps Practice on My plan
- **THEN** the Practice tab opens and is selected in the tab bar

#### Scenario: After the day's minutes
- **WHEN** the Practice tab stands on the practice more page and the learner taps Practice on My plan
- **THEN** the Practice tab shows a card of a new session with the clock at 0:00, and no "Practice for N more minutes" button

#### Scenario: After "I'm done for today"
- **WHEN** the Practice tab stands on "See you tomorrow" and the learner taps Practice on My plan
- **THEN** the Practice tab shows a card of a new session with the clock at 0:00

#### Scenario: After a restart
- **WHEN** the app was restarted after the day's minutes and the learner taps Practice on My plan before opening the Practice tab
- **THEN** the Practice tab loads and shows a card of a new session, not the practice more page

#### Scenario: From a deck page
- **WHEN** the learner taps Practice on the page of the plan's 6th deck
- **THEN** the deck page closes, the Practice tab opens, and the round holds the same cards it would hold from a tab tap

#### Scenario: A round was open
- **WHEN** the learner left a round in the middle, went to a deck page, and taps Practice
- **THEN** the Practice tab shows the same round at the same card, and its clock goes on from where it was

#### Scenario: Analytics
- **WHEN** the learner taps Practice on a deck page
- **THEN** one `practice_button_tapped` event is sent with `from` = `deck`

### Requirement: The top of My plan says the plan's size
The green band on top of My plan SHALL show "YOUR PLAN", the title "Your next N words" (N = the plan's size, `goalWords`, exact), the bar, the count line and the garden, with a small Kai beside the texts. The title SHALL never be cut with "…": a long title takes a second line. The band, the plan box and the plan pop-up of onboarding SHALL NOT show the plan's personal goal sentence.

#### Scenario: A plan of 511 words
- **WHEN** My plan shows a plan of 511 words with 12 planted
- **THEN** the band says "Your next 511 words" and "12 planted · 499 to go", and no sentence about the learner's goal

#### Scenario: A long language, right to left
- **WHEN** the app is in Persian
- **THEN** the whole title shows, on one or two lines, with no "…"

#### Scenario: Onboarding
- **WHEN** the plan box or the plan pop-up of onboarding shows
- **THEN** it shows "Your next N words" and no goal sentence

### Requirement: A finished deck says it is done
A deck row whose words are all planted SHALL say "N planted · done" in place of "N planted · 0 to go", with the plural form of the app's language. The plan's count line on the band SHALL do the same when every word of the plan is planted.

#### Scenario: Finished deck
- **WHEN** a deck has 13 words and all 13 are planted
- **THEN** its row says "13 planted · done"

#### Scenario: Words left
- **WHEN** a deck has 13 words and 8 are planted
- **THEN** its row says "8 planted · 5 to go"

