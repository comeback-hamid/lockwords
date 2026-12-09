## ADDED Requirements

### Requirement: Live Kai plays the states of the animation guide
Live Kai SHALL be drawn from the parts and pins of `docs/design/CHARACTER-KAI-V2.html` and SHALL play the guide's states with the guide's numbers. Each app state plays the guide state named in the guide's table "appStates". The app's copy of the numbers (`src/kai/v3/kai-spec.json`) SHALL equal the guide's.

#### Scenario: A mood changes
- **WHEN** Kai's state goes from idle to thinking
- **THEN** his arm, head and leaves glide to the thinking pose, and no part jumps

#### Scenario: A one-shot ends
- **WHEN** a wave, a hop or another one-shot has played for its hold time
- **THEN** Kai goes to the state it returns to; a reaction (tap, yes, cheer) goes back to the mood Kai was in

#### Scenario: Reduce Motion or a hidden screen
- **WHEN** Reduce Motion is on, or Kai's screen is not in front
- **THEN** Kai shows the state's pose and prop with no motion

#### Scenario: Rest
- **WHEN** Kai has stayed in a resting state for its move and three breaths
- **THEN** his small moves fade out and he holds still, until something happens or 20 seconds pass

### Requirement: A tap on Kai
A tap on a Kai that is not a button SHALL play the tap reaction over what Kai is doing, with one light tap of the phone.

#### Scenario: Tap while thinking
- **WHEN** the learner taps Kai while he thinks
- **THEN** Kai squashes and springs back with his thinking arm and question mark still there, and the phone taps once

### Requirement: Kai pops in with his screen
On the round card, Kai's message, "all done", the estimate page and the commitment page Kai SHALL play the enter moment first, then his whole state.

#### Scenario: Round card
- **WHEN** the round card shows
- **THEN** Kai pops in (700 ms), then hops three times
