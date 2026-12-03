# Lockwords V2: rules that pictures cannot show

These go into `docs/product.md` when the V2 design is approved. Source: Hamid, 2026-12-02.

## Intro cards
- Card 4 is a moving flashcard, in a loop: it swipes right and shows "Got it · less review", comes back, swipes left and shows "Hard · more review · on your lock screen".
- For A0 and A1 the intro text is in the learner's own language.

## Kai chat in onboarding
- Kai asks 2 to 4 short questions and decides the number itself.
- Tap options are shown only when most people would pick one of them (2 or 3 options). Open questions have no options: "What's your name?", "What do you do?".
- "Making your plan" shows 4 or 5 steps.
- After the plan box there is no typing. The learner can open the plan (only X closes it) or tap "Let's practice your first deck".

## First review tutorial
- Five steps: tap to flip, Hard, Got it, Too easy, Undo.
- The panel takes about one third of the screen, with large text.
- The text types in, letter by letter. A short vibration starts each step.
- Each step waits for the right move. Everything else is off during the tutorial, also "Make a sentence".
- The gesture hint moves (the arrow slides the way the card should go).
- Undo is a button under the progress bar, on the right. In step 5 a green ring is drawn around it. No extra arrow button.
- For A0 and A1 the tutorial is in the learner's own language.

## Review home
- No "Your next 1,000 words" band here. It lives on the Decks tab.
- The headline says what is waiting as two numbers: "10 new words + 4 to review".
- The widget setup card sits on top until the widget is set up or the card is closed. Widget setup is not part of onboarding. Profile keeps a fixed row for it.
- After the first round of the day, the button says "Continue" (round 2, 2026-12-03). Both numbers are then 0.

## Continue and practice (round 2, 2026-12-03)
- "All cards done" has one main button: Continue. It starts the next round, again and again. It replaces "Learn 5 more words".
- A next round mixes practice checks of the round before (Hard words first) with 5 new words: about 2 checks, then a new word.
- A practice check never moves a word up. Right: nothing changes. Wrong: the same as Hard. A skip changes nothing, and the word does not come back as a card.
- A word is practiced with each of its two checks once a day at most.
- No new word ready and nothing to practice: "New words are being prepared", no Continue button.

## Kai notices the level (round 2, 2026-12-03)
- After 20 new words that were mostly Too easy (8 or more) or mostly Hard (10 or more), Kai asks. Nothing changes yet.
- Yes: Kai watches the next 20 new words. Still the same: the server changes the decks that are not started, and Kai shows the "What changed" card. Not the same any more: Kai says nothing.
- No: Kai does not ask for 7 days. After a change Kai does not ask for 7 days either.
- Where: a line with Kai on "All cards done" ("Kai has something to say") and a dot on the Kai button in Decks. A tap opens the Kai chat with the message.

## Quick checks
- Any swipe on a quick check skips it. The stamp says SKIP in every direction.
- Among the words due today, 1 in every 3 items is a quick check (round 2; it was 1 in 5). The first round of a new learner keeps its exactly 2 checks.
- After an answer Kai says nothing. The right option turns green, a wrong one red, then the next card comes.

## Decks
- A gray strip sits between the green plan band and the list. "Edit" is in that strip.
- In edit mode: a drag handle on the right of every row. No remove button on the pictures. A row is removed by swiping it left. When edit mode opens, one row slides left a little, shows the red Delete behind it, and slides back. This happens once, as a hint.
- A deck that is prepared (the next two decks): tap a word and that one card opens over the list, as big as the screen allows. It shows the back side only: picture, word, sound, meaning, example. No stack of cards, no flip, no swipe, no "Make a sentence". An X in the top corner closes it.
- A deck that is not prepared yet shows the words only. No card opens.
- A deck page has no "Practice these words" or "Start this deck" button. A deck starts when its turn comes. To start it sooner, the learner moves it up in Edit.
- The Kai chat that opens from the Kai button keeps the chat screens and words the app has today (own deck, single word, question).
- Kai speaks in short separate bubbles, with emoji and bold key words, as in every Kai chat.
- Every Kai chat has the translation switch at the top right. It starts on for A0 and A1. When it is on, each Kai line shows the learner's language under it. A tap option is one line only: with the switch on it is in the learner's language, with the switch off it is in the language they learn.

## Profile
- No "Daily reminder" row and no "Voice" row in this version.
- Log in page: one illustration, "Log in", "So you never lose your progress.", three buttons. No progress bar, no deck.

## Not design: engineering
- Word sound: today the phone's own voice says the word, and the quality is low. Replace it with a better voice (ElevenLabs, Gemini or OpenAI speech), made once per word on the server and kept.
- Full right-to-left mirroring for Persian and Arabic is tech debt. This version only right-aligns the text.
