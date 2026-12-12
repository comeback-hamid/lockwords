## ADDED Requirements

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
My plan SHALL show a floating **Practice** button at the bottom while the plan is shown. It SHALL stay visible while the list scrolls. On iOS it SHALL sit above the floating tab bar. The list SHALL keep enough room under its last row that the last row can scroll fully above the button. The button SHALL NOT show while the plan loads, fails to load, does not exist yet, or is in Edit mode.

#### Scenario: Plan shown
- **WHEN** My plan shows a plan
- **THEN** a "Practice" button is visible at the bottom, above the tab bar

#### Scenario: Last row not hidden
- **WHEN** the learner scrolls My plan to the end
- **THEN** the last row ("+ New deck") is fully visible above the button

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

### Requirement: The Practice button opens the Practice tab
A tap on the Practice button SHALL open the Practice tab, as a tap on the tab itself does. From a deck page it SHALL close the deck page. It SHALL NOT start a round of only that deck: practice follows the plan's order. Each tap SHALL send `practice_button_tapped` with `from` = `plan` or `deck`.

#### Scenario: From My plan
- **WHEN** the learner taps Practice on My plan
- **THEN** the Practice tab opens and is selected in the tab bar

#### Scenario: From a deck page
- **WHEN** the learner taps Practice on the page of the plan's 6th deck
- **THEN** the deck page closes, the Practice tab opens, and the round holds the same cards it would hold from a tab tap

#### Scenario: A round was open
- **WHEN** the learner left a round in the middle, went to a deck page, and taps Practice
- **THEN** the Practice tab shows the same round at the same card

#### Scenario: Analytics
- **WHEN** the learner taps Practice on a deck page
- **THEN** one `practice_button_tapped` event is sent with `from` = `deck`
