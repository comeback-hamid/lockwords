# Lockwords V2: rules that pictures cannot show

These go into `docs/product.md` when the V2 design is approved. Source: Hamid, 2026-12-02.

## Intro cards
- Card 4 is a moving flashcard, in a loop: it swipes right and shows "Got it · less review", comes back, swipes left and shows "Hard · more review · on your lock screen".
- For A0 and A1 the intro text is in the learner's own language.

## Kai chat in onboarding
- Kai asks 2 to 4 short questions and decides the number itself. One of them is always the goal question (round 2): what the learner wants to reach in the next 3 to 6 months. Kai does not push for a date.
- Tap options are shown only when most people would pick one of them (2 or 3 options). Open questions have no options: "What's your name?", "What do you do?".
- "Making your plan" shows 4 or 5 steps. Its title and each step are one line: the learner's own language while the translation switch is on, the learned language while it is off (round 2). The same for the plan box, the plan pop-up and their buttons. Kai's spoken bubbles keep the line and its translation.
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

## Quick checks
- Any swipe on a quick check skips it. The stamp says SKIP in every direction.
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
- In Make a sentence and every question about a word, an example Kai gives is always new: never the card's own example, never one given before for that word (round 2).

## Profile
- No "Daily reminder" row and no "Voice" row in this version.
- Log in page: one illustration, "Log in", "So you never lose your progress.", three buttons. No progress bar, no deck.

## Not design: engineering
- Word sound: today the phone's own voice says the word, and the quality is low. Replace it with a better voice (ElevenLabs, Gemini or OpenAI speech), made once per word on the server and kept.
- Full right-to-left mirroring for Persian and Arabic is tech debt. This version only right-aligns the text.
