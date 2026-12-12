## ADDED Requirements

### Requirement: Live Kai follows guide 2.2
Live Kai SHALL use the artwork, pins, timings and states of the 2.2 handoff (`docs/design/CHARACTER-KAI-V2.html`, `version` 2.2). The app's copy of its numbers SHALL be made from the guide by `npm run kai:spec` and SHALL match it. The 19 states, `hidden` and the 39 app state names SHALL keep their names and meanings.

#### Scenario: The copy matches the guide
- **WHEN** the tests compare `src/kai/v3/kai-spec.json` with the guide's JSON
- **THEN** they are equal and the version is 2.2

#### Scenario: Same as the guide
- **WHEN** Kai is shown in idle, hello, thinking, speaking, celebrate and tap next to the guide's playground at the same size
- **THEN** each pair has the same shapes, colors and motion (pictures in the PR)

#### Scenario: A tap
- **WHEN** the learner taps Kai
- **THEN** his head tucks down, pops up and settles with a small leaf recoil, the pot does not change shape, and the phone taps once

### Requirement: Reduce Motion with guide 2.2
With Reduce Motion on, Kai SHALL show each state's pose and prop still, a change of state SHALL be a 200 ms fade, the leaves SHALL not swing after a change, and a one-shot SHALL still return after its hold time without replaying.

#### Scenario: Celebrate with Reduce Motion
- **WHEN** Reduce Motion is on and Kai is set to celebrate
- **THEN** Kai fades to the celebrate pose with its sparkles, holds still, and returns to idle after the hold time

### Requirement: A prop leaves from where it is
When the prop changes, the old prop SHALL shrink and fade from its current size and opacity, not from full size. A prop that has not shown yet SHALL be removed at once.

#### Scenario: Quick prop change
- **WHEN** Kai goes from thinking to speaking while the question mark is still popping in
- **THEN** the question mark fades out from its current size, with no jump

### Requirement: Kai under 48 points is the avatar head
A Kai drawn under 48 points tall SHALL be the guide's 32-unit avatar head (blink, a leaf wiggle when Kai has something to say, scale 0.94 when pressed). From 48 points the full figure SHALL show; under 64 points it SHALL show no props.

#### Scenario: The logo mark on the welcome screen
- **WHEN** the welcome screen shows the 28 point Kai mark next to the name
- **THEN** it is the avatar head, which blinks, with no pot and no props

#### Scenario: The tutorial coach
- **WHEN** the tutorial coach shows Kai at 52 points in a state with a prop
- **THEN** the full figure shows without the prop

### Requirement: Widget and splash Kai use the 2.2 artwork
The widget's Kai pictures and the splash pictures SHALL be drawn from the 2.2 artwork (the still pose of each mood), not from the old Figma export.

#### Scenario: Widget pictures made again
- **WHEN** `npm run widget:kai` and `npm run splash:gen` run
- **THEN** the pictures show Kai with the open book and seed stamp on his pot, as in the guide

### Requirement: An eager Kai for the practice more page
The app SHALL have the app state `eager` for the page that offers more practice. It SHALL play the guide's `eager` state when the guide has one, and the guide's `cheer` until then, with no change in the screen that uses it.

#### Scenario: Guide without eager
- **WHEN** the practice more page shows Kai in `eager` and the guide has no `eager` state
- **THEN** Kai plays `cheer`

#### Scenario: Guide with eager
- **WHEN** a guide with an `eager` state is copied in with `npm run kai:spec`
- **THEN** the same page plays it
