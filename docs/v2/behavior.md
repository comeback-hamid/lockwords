# Lockwords V2: rules that pictures cannot show

These go into `docs/product.md` when the V2 design is approved. Source: Hamid, 2026-12-02.

## Intro cards
- Card 4 is a moving flashcard, in a loop: it swipes right and shows "Got it · less review", comes back, swipes left and shows "Hard · more review · on your lock screen".
- For A0 and A1 the intro text is in the learner's own language.

## Kai chat in onboarding
- Kai asks 2 to 4 short questions and decides the number itself. One of them is always the goal question (round 2): what the learner wants to reach in the next 3 to 6 months. Kai does not push for a date.
- Tap options are shown only when most people would pick one of them (2 or 3 options). Open questions have no options: "What's your name?", "What do you do?".
- "Making your plan" shows 5 or 6 steps, one of them "Checking the words fit your level" (round 3), after "Checked every word". Its title and each step are one line: the learner's own language while the translation switch is on, the learned language while it is off (round 2). The same for the plan box, the plan pop-up and their buttons. Kai's spoken bubbles keep the line and its translation.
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
- After the first round of the day is done, the button says "Continue", not "Start". It opens the next round (round 2, 2026-12-03).

## All cards done (round 2, 2026-12-03)
- One main button: "Continue". There is no "Learn 5 more words". Each tap opens the next round: practice of the round before, then 5 new words.
- With "Continue" the line above it is "You finished this round. Continue to practice these words and learn 5 new ones." The old line ("You reviewed every word due today. New reviews will be ready tomorrow.") shows only when there is no "Continue".
- When no next round is ready: the line "New words are being prepared." and no button.
- A double tap on "Continue" asks the server once. If the call fails, the screen stays and says so.
- When Kai has something to say, a row with Kai's face and "Kai has something to say" sits under the button. A tap opens the chat with it. The app asks the server for it every time this screen shows. The server makes the notice just after the last swipe of a round, so with nothing there the app asks again after 1.5 and 5 seconds while the screen still shows.

## Continue and practice (round 2, 2026-12-03)
- A next round mixes practice checks of the round before (Hard words first) with 5 new words: about 2 checks, then a new word.
- A practice check never moves a word up. Right: nothing changes. Wrong: the same as Hard. A skip changes nothing, and the word does not come back as a card.
- A word is practiced with each of its two checks once a day at most.
- **Round 3 (2026-12-05):** a round that starts has at least 10 items. Fewer due and new words: practice checks of words seen before fill it, Hard words first. Nothing to practice: the round stays short. A round left in the middle is not filled again.
- **Round 3:** a word swiped Got it gets one practice check later in the same round, after at least 3 other items (at the end when fewer are left). Not after Hard or Too easy, and not in the learner's very first round. Undo of the Got it swipe takes the practice check away too.

## Kai notices the level (round 2, 2026-12-03)
- After 20 new words that were mostly Too easy (8 or more) or mostly Hard (10 or more), Kai asks. Nothing changes yet.
- Yes: Kai watches the next 20 new words. Still the same: the server changes the decks that are not started, and Kai shows the "What changed" card. Not the same any more: Kai says nothing.
- No: Kai does not ask for 7 days. After a change Kai does not ask for 7 days either.
- Where: a line with Kai on "All cards done" ("Kai has something to say") and a dot on the Kai button in Decks. A tap opens the Kai chat with the message.

## Quick checks
- Any swipe on a quick check skips it. The stamp says SKIP in every direction.
- Among the words due today, 1 in every 3 items is a quick check (round 2; it was 1 in 5). The first round of a new learner keeps its exactly 2 checks.
- After an answer Kai says nothing. The right option turns green, a wrong one red, then the next card comes.
- A practice check (in a next round, a test of a word from the round before) looks like every quick check. When it is skipped it just leaves: its word does not come back as a card. Undo takes a practice answer back like every answer.

## Decks
- A gray strip sits between the green plan band and the list. "Edit" is in that strip.
- In edit mode: a drag handle on the right of every row. No remove button on the pictures. A row is removed by swiping it left. When edit mode opens, one row slides left a little, shows the red Delete behind it, and slides back. This happens once, as a hint.
- A deck that is prepared (the next two decks): tap a word and that one card opens over the list. It is the review card's back side: the same component, in a box of the same size as the card in a round, so the ratio and the picture crop are the same (round 2, 2026-12-03). It shows picture, word, sound, meaning, example. No stack of cards, no flip, no swipe, no "Make a sentence". An X above the card closes it; a tap beside the card closes it too.
- A deck that is not prepared yet shows the words only. No card opens.
- Level squares on a deck row and on the deck page: gray for a word that was never reviewed, green from the first review. A deck that is not started is all gray (round 2, 2026-12-03).
- Kai's notice (round 2, 2026-12-03): the app asks the server for it every time the Decks tab opens. While there is one, the round Kai button has a red dot and a tap opens the chat with the notice, not the usual Kai chat. In that chat nothing is typed. Step 1: Kai's lines come one by one, then two options in one language (by the translation switch); the tapped option becomes the learner's bubble, Kai answers, and the dot is gone. Step 2: Kai's line, the "What changed" card and one option, "Show my plan", which closes the chat and shows the Decks tab; the server is told that the card was seen. If an answer cannot be saved, the options come back with "Try again".
- A deck page has no "Practice these words" or "Start this deck" button. A deck starts when its turn comes. To start it sooner, the learner moves it up in Edit.
- The Kai chat that opens from the Kai button keeps the chat screens and words the app has today (own deck, single word, question).
- Kai speaks in short separate bubbles, with emoji and bold key words, as in every Kai chat.
- Every Kai chat has the translation switch at the top right. It starts on for A0 and A1. When it is on, each Kai line shows the learner's language under it. A tap option is one line only: with the switch on it is in the learner's language, with the switch off it is in the language they learn.
- In Make a sentence and every question about a word, an example Kai gives is always new: never the card's own example, never one given before for that word (round 2). The tap option "Show me an example" asks the server like a typed question; the app never shows the card's own example there. A typed ask for an example ("another example", also in the learner's own language) is a request too: it is not judged as a sentence, Kai gives a new example, and the word's level does not change.

## Profile
- No "Daily reminder" row and no "Voice" row in this version.
- Log in page: one illustration, "Log in", "So you never lose your progress.", three buttons. No progress bar, no deck.

## Not design: engineering
- Word sound: today the phone's own voice says the word, and the quality is low. Replace it with a better voice (ElevenLabs, Gemini or OpenAI speech), made once per word on the server and kept.
- Full right-to-left mirroring for Persian and Arabic is tech debt. This version only right-aligns the text.
