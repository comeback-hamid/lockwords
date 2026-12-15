# kai/mobile Specification

## Purpose
The chat parts every Kai chat screen is built from, so all chats look and behave the same.

## Requirements

### Requirement: Kai chat screen parts
A Kai chat screen SHALL have: a Kai header at the top (one big, live, moving Kai, no page title, no small avatars), messages that scroll under it, Kai's messages as separate bubbles on the left with **bold** key words, the user's messages as green bubbles on the right, and a composer at the bottom.

#### Scenario: Bubbles
- **WHEN** a chat shows a Kai message "Nice to meet you, **Maya**!" and a user message "Maya"
- **THEN** Kai's bubble is on the left with "Maya" in bold, and the user's bubble is green on the right

#### Scenario: Live header
- **WHEN** a chat screen opens
- **THEN** the header shows the live Kai (not a picture), labelled "Kai" for screen readers

### Requirement: Reply options
When the choices are fixed, the chat SHALL show them as pills stacked on the right, just above the composer, with the hint "Tap an option, or type your own". Tapping a pill sends its text as the user's message. Typing and sending does the same with the typed text.

#### Scenario: Tap an option
- **WHEN** the user taps the pill "Ordering food"
- **THEN** a green bubble "Ordering food" appears and the pills go away

### Requirement: Composer
The composer SHALL show a text box with a placeholder and a round button: a mic when the box is empty, a green send arrow when it has text. Sending clears the box. Empty text cannot be sent.

#### Scenario: Send
- **WHEN** the user types "Maya" and taps send
- **THEN** the message is sent and the box is empty

### Requirement: Deck card
The deck card SHALL show the level, the deck's own word count ("A2+ · 20 WORDS" for a deck of 20) and the title in quotes, in one of four states: proposed (the reason line and a Generate button), generating ("Making your deck…", a progress bar and "n / 20 WORDS", no button), ready ("JUST NOW" and one level square per word; tapping it opens the deck), disabled (grayed, no button, not tappable). With translations on, a title translation shows under the title in smaller gray text.

#### Scenario: States
- **WHEN** the card is shown in the New words chat as proposed, then generating, then ready
- **THEN** it shows the Generate button, then the progress bar with no button, then "IN YOUR WORD LIST"

#### Scenario: Ready wording
- **WHEN** a ready card of 20 words is shown in the New words chat, and the first deck (10 words) in onboarding
- **THEN** the first says "20 WORDS · IN YOUR WORD LIST" and the second "10 WORDS · ADDED TO YOUR DECKS"

#### Scenario: Size
- **WHEN** a ready card is shown for a deck of 10 and for a deck of 30
- **THEN** the first shows "10 WORDS" and 10 squares, the second "30 WORDS" and 30 squares

#### Scenario: Translation
- **WHEN** a card with the title "Pedir comida" and the translation "Ordering food" is shown with translations on, then off
- **THEN** "Ordering food" shows under the title, then does not

#### Scenario: Disabled
- **WHEN** a card is shown as disabled
- **THEN** it has no Generate button and tapping it does nothing

### Requirement: Deck card count
While a deck is generating, its card's count SHALL go up by one about every 1.6 seconds, stop at N − 1, and jump to N when the deck is ready. Kai's `making` state shows the same progress.

#### Scenario: Timed count
- **WHEN** the deck has been generating for 5 seconds
- **THEN** the card shows "3 / 10 WORDS", and never more than "9 / 10 WORDS" until the deck is ready

### Requirement: Kai moves
Kai SHALL be drawn live from the character spec (`src/kai/character-spec.json`) in its chat form, at 60 frames a second, and look and move like the same state on `docs/design/CHARACTER.html`. Every chat-form state in the spec SHALL be accepted. A state change SHALL be soft (every pose number moves part of the way to its target each frame, as the spec's `poseSmoothing` says). Kai SHALL blink on its own as the spec's `blink` rule says.

#### Scenario: Same as the design page
- **WHEN** Kai is shown in `greeting`, `idle`, `listening`, `thinking`, `speaking`, `making` (half done), `celebrate`, `waiting` and `oops`, next to the same state on `docs/design/CHARACTER.html`
- **THEN** each pair has the same shape, colors, motion and effect (checked by screenshots in the PR)

#### Scenario: Unknown state
- **WHEN** a screen asks for a state the spec does not have
- **THEN** Kai shows `idle`

### Requirement: One-shot states return
A state with `holdMs` in the spec SHALL play once, hold for `holdMs`, then go to its `returnsTo` state (`previous` = the state before it). A screen that sets a new state during the hold SHALL win.

#### Scenario: Greeting then idle
- **WHEN** a screen shows Kai in `greeting`
- **THEN** Kai waves for 2 seconds, then is in `idle`

#### Scenario: Celebrate then idle
- **WHEN** a screen shows Kai in `celebrate`
- **THEN** after 2.4 seconds Kai is in `idle`

### Requirement: Making shows progress
In `making`, the body SHALL fill from left to right with the progress the screen gives (0 to 1). With no progress given, it follows the spec's `fakeProgress` rule.

#### Scenario: Half done
- **WHEN** Kai is in `making` with progress 0.5
- **THEN** about half of the body's slabs are lit

### Requirement: Reduce Motion
With the phone's Reduce Motion setting on, Kai SHALL show each state's still pose with no loops, no one-shot moves and no effects. State changes still show.

#### Scenario: Reduce Motion
- **WHEN** Reduce Motion is on and Kai is in `greeting`
- **THEN** Kai shows the greeting pose without waving, and goes to `idle` after `holdMs` as usual

### Requirement: Kai types
In every chat with Kai (the onboarding chat and the Use it chat), each Kai bubble SHALL come after a Kai bubble with three moving gray dots, shown for about one second (0.8 s for a short line, up to 1.2 s for a long one). The dots are then replaced by the whole message at once. When Kai sends several bubbles in a row, each one gets its own dots, one after another. Reply options show only after Kai's last bubble of the turn. The composer works the whole time.

#### Scenario: Typing
- **WHEN** Kai says "Hi! I’m Kai 👋"
- **THEN** a dots bubble shows first (labelled "Kai is typing"), and about one second later the message shows in its place

#### Scenario: Several bubbles
- **WHEN** Kai sends 5 bubbles in a row
- **THEN** each bubble has its own dots first, and they show one after another, never at the same time

#### Scenario: Use it chat
- **WHEN** the learner sends a sentence in the Use it chat and Kai answers with 2 lines
- **THEN** each line comes after its own dots

#### Scenario: Options wait
- **WHEN** Kai's turn ends with reply options
- **THEN** the options show after the last bubble, not before

#### Scenario: Generate waits
- **WHEN** a proposed deck card is shown and Kai is still typing the line after it
- **THEN** the card's Generate button keeps its place but cannot be seen or tapped until that line is shown

### Requirement: A tapped option moves up
Tapping a reply option SHALL move that pill up into the chat, where it becomes the user's green bubble (about 0.3 s). The other pills fade out. With Reduce Motion on, the bubble just appears.

#### Scenario: Tap
- **WHEN** the user taps "Ordering food"
- **THEN** the pills are gone and a green bubble "Ordering food" is the last user message

### Requirement: Kai's state follows the chat
The Kai header SHALL show: `greeting` when the chat opens (then `idle`); `listening` while the composer has text; `thinking` while the app waits for the server; `speaking` while a dots bubble shows; `making` with the deck progress while the deck is made; `celebrate` when the deck is ready (then `idle`); `oops` when a server call fails (then `idle`); `waiting` when it is the user's turn and nothing happened for 20 seconds. Any typing or tap leaves `waiting`.

#### Scenario: Busy
- **WHEN** the user taps Generate
- **THEN** Kai is in `making` until the deck is ready, then in `celebrate`

#### Scenario: Quiet
- **WHEN** Kai asks for the name and the user does nothing for 20 seconds
- **THEN** Kai is in `waiting`, and in `listening` as soon as the user types

### Requirement: Translation line
A Kai bubble SHALL be able to show a translation: under the message, after a thin divider line, in a smaller gray font. It shows only when the screen says translations are on and the message has one. User bubbles never show one.

#### Scenario: On
- **WHEN** a Kai message "¡Hola Maya!" with the translation "Hi Maya!" is shown with translations on
- **THEN** the bubble shows the message, a divider, and "Hi Maya!" in smaller text

#### Scenario: Off
- **WHEN** the same message is shown with translations off
- **THEN** the bubble shows only "¡Hola Maya!"

### Requirement: Composer without a mic
A screen SHALL be able to turn the composer's mic off. Then the round button shows only when the box has text (the green send arrow).

#### Scenario: No mic
- **WHEN** a screen turns the mic off and the box is empty
- **THEN** the composer shows no round button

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

### Requirement: Kai's first-round message in the Kai tab
After the first round's Day 1 card, the app SHALL open the Kai tab and Kai SHALL say the first-round message as a talk, the same way as Kai's other messages (typing dots, the lines, one option). A tap on the option goes back to Review, and the next round starts. The app asks for messages with `flow=3`.

#### Scenario: Easy first round
- **WHEN** the learner swipes on from the Day 1 card and Kai has the easy first-round message
- **THEN** the Kai tab opens, Kai types, then says the message with "Cool, I’ll keep swiping 👍"
- **AND** a tap on "Cool, I’ll keep swiping 👍" goes back to Review and the next round starts

#### Scenario: About right
- **WHEN** the message has kind fit
- **THEN** Kai says "Congrats on your first practice! 🎉 The level of your cards looks right. …" with the two options "Cool, I’ll keep swiping 👍" and "Change my plan", and no card follows

#### Scenario: Change my plan from the message
- **WHEN** the learner taps "Change my plan"
- **THEN** it shows as the learner's bubble, goes to Kai's chat as their text with the message's id, and Kai's plan-change talk goes on in the Kai tab (no way back to Review is forced)

#### Scenario: The level notice
- **WHEN** Kai has a 20-swipe level notice (easy tells, hard asks)
- **THEN** it is said in the Kai tab as today, with the new lines about checking the next decks, and its result is the "What changed" card

#### Scenario: The result comes later
- **WHEN** the deck-fit check ends after the learner went back to Review
- **THEN** the Kai tab gets its dot, and after the next round card the Kai tab opens with the "What changed" card and "Show my plan", as today

#### Scenario: No message, or it failed to load
- **WHEN** the server has no message or the read fails
- **THEN** Review goes on to the next round, as today

### Requirement: The notice event says what it was
The `kai_notice_shown` event SHALL carry `kind` (easy, hard or fit) and `first_round` (true or false).

#### Scenario: First-round message shown
- **WHEN** the easy first-round message is said
- **THEN** `kai_notice_shown` is sent with `kind: "easy"` and `first_round: true`

### Requirement: Kai's own lines follow the translation switch
The lines the Kai tab says itself (Kai's line when it is opened from a card and the three things it offers there, the question of "Add your own deck") SHALL be shown like every Kai line: in the learned language with the translation switch off, in the learner's own language with it on. The app reads them once from `GET /v1/kai/tab-script`. Until they are here, or with a server that does not have them, the app's own text is shown.

#### Scenario: Switch off
- **WHEN** a Persian speaker learning English opens Kai from the card of "three" with the switch off
- **THEN** Kai's line and the three options are in English

#### Scenario: Switch on
- **WHEN** the same learner has the switch on
- **THEN** Kai's line and the three options are in Persian, with "three" kept

### Requirement: An option to say has one label
A tap option with no translation (a sentence or word to say in the learned language) SHALL show and be sent in the learned language with the switch on and off.

#### Scenario: The example sentence
- **WHEN** Kai offers "I have three bags." with no translation and "Skip this word" with one, and the switch is on
- **THEN** the first shows in English and the second in the learner's language

### Requirement: Report a Kai message on Android
On Android, every Kai chat (the onboarding chat, the Kai tab, Make a sentence) SHALL have one report flag in its top bar once Kai has said something, unless the server hides it. The flag SHALL report Kai's last 5 messages. Press and hold on a message of Kai SHALL report that message, also when the flag is hidden. Both SHALL open a sheet in the app with four reasons and a Send button. On iOS and in a browser there SHALL be neither.

#### Scenario: The flag
- **WHEN** a Kai chat on Android shows messages of Kai
- **THEN** the top bar has one button named "Report Kai's messages", and no message has a button next to it

#### Scenario: The flag is hidden by the server
- **WHEN** the server says the flag is off
- **THEN** there is no flag, and press and hold on a message of Kai still opens the sheet

#### Scenario: The server does not answer
- **WHEN** the app cannot ask the server about the flag
- **THEN** the flag shows

#### Scenario: Press and hold
- **WHEN** the learner presses and holds a message of Kai
- **THEN** the sheet opens for that message; on the learner's own message nothing happens

#### Scenario: Send a report
- **WHEN** the learner opens the sheet, picks "Wrong information" and taps Send
- **THEN** the report goes to the server with the text and the reason, and the sheet says thank you

#### Scenario: No reason picked
- **WHEN** the sheet opens
- **THEN** Send cannot be tapped until a reason is picked

#### Scenario: The report does not arrive
- **WHEN** the server does not take the report
- **THEN** the sheet stays open, says it was not sent, and Send can be tapped again

#### Scenario: iPhone and web
- **WHEN** the same chat opens on iOS or in a browser
- **THEN** there is no flag, press and hold does nothing, and the bubble and the top bar are drawn as before
