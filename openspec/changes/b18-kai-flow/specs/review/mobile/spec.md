## ADDED Requirements

### Requirement: Review sends the learner to the Kai tab for Kai's message
After the round card, when Kai has a message the learner has not read, the Review tab SHALL open the Kai tab with that message, and SHALL NOT show a screen or page of its own for it. It SHALL do this once per message. When the learner comes back to the Review tab, the next round SHALL start (the widget setup card first when it is due).

#### Scenario: Kai has a new message
- **WHEN** the learner swipes the round card and Kai has an unread message
- **THEN** the Kai tab opens and Kai says the message there

#### Scenario: Back on Review
- **WHEN** the learner comes back to the Review tab after Kai's message
- **THEN** the next round starts

#### Scenario: A message that was read but not answered
- **WHEN** the learner swipes the next round card and the same message still waits
- **THEN** the next round starts and the Kai tab is not opened again

#### Scenario: The app was closed while the learner was in the Kai tab
- **WHEN** the app starts again and the learner opens the Review tab
- **THEN** the same round card shows again

### Requirement: The Kai button's coach
The first time the back of a card shows the round Kai button, the app SHALL show a small green coach beside the button that says "Tap Kai to ask about this word", with a ring around the button. It SHALL show once per install (the flag is kept on the phone, and a fresh install and Delete account clear it). It SHALL NOT take a touch: the card can still be turned and swiped. It SHALL go when the card is turned back or leaves. It SHALL NOT show during the first round's swipe lesson.

#### Scenario: The first card back in the Review tab
- **WHEN** the learner turns a card to its back in the Review tab for the first time
- **THEN** the coach shows beside the Kai button, with a soft tap and a pop

#### Scenario: Swiping with the coach on screen
- **WHEN** the learner swipes the card while the coach shows
- **THEN** the swipe counts, and the coach leaves with the card and does not come again

#### Scenario: A tap on Kai
- **WHEN** the learner taps the round Kai button
- **THEN** the Kai tab opens about that word
