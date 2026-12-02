## ADDED Requirements

### Requirement: Four options when the chat opens
The Kai chat SHALL show the four options (Change my plan, Make my own deck, Add a word, Ask a question) when it opens and Kai's newest line has no options of its own.

#### Scenario: Open again
- **WHEN** the learner opens the chat again and Kai's last line had no options
- **THEN** the four options show above the text box

### Requirement: One line per option
With the translation switch on, a tap option SHALL show only its text in the learner's own language. With the switch off it shows the text in the learned language. The tapped text is what is sent.

#### Scenario: Switch on
- **WHEN** the switch is on and an option has a translation
- **THEN** the option shows the translation only

### Requirement: The plan change in the chat
After Kai says it is changing the plan, the chat SHALL wait for the change (Kai works, no option can be tapped), then ask Kai to say what changed. The "What changed" card shows under Kai's first line: added decks, harder decks, changed decks, removed decks, and "Decks you already started did not change." A change that was running when the chat was closed is picked up when the chat opens again.

#### Scenario: Done
- **WHEN** the change is done
- **THEN** the card shows, with the options "Change something else" and "Show my plan"

#### Scenario: Show my plan
- **WHEN** the learner taps "Show my plan"
- **THEN** the chat closes and the Decks tab shows the new plan
