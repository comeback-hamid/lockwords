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
- The text types in, letter by letter. Each step starts with a soft tap and the short "pop" (round 5; it was a short vibration).
- Each step waits for the right move. Everything else is off during the tutorial, also "Make a sentence".
- The gesture hint moves (the arrow slides the way the card should go).
- Undo is a button under the progress bar, on the right. In step 5 a green ring is drawn around it. No extra arrow button.
- For A0 and A1 the tutorial is in the learner's own language.

## Review is always the stack (round 4, 2026-12-05; app, R10)
These win over "Review home" and "All cards done" below, which are for the builds that are out.
- No Start, Done or Continue screen. The tab shows a card. The server's list is cut into rounds: 15 items or fewer is one round, a longer list is cut into as few rounds as can be, of even size (20 items: 10 + 10; 31: 11 + 10 + 10). 16 to 19 items are one round (item 128, 2026-12-09: no round is under 10; it was two rounds of 8 to 10). Words made while a round is open wait for the next round; fewer than 10 of them are never a round of their own while the server has a next round (that round opens, and it holds them).
- The last card of a round is the round card. It counts what the learner did in this round, from the app's own log: new words (stage 0 when swiped), words reviewed, practice right of all. Undo takes the last count back; a swipe that could not be saved does not count. The practice row shows only when there was practice.
- The streak line shows from 2 days. The streak, and whether this is the first round card of the day, come from the server's summary; the phone marks the day (the key `lockwords.streakShown`). No connection: no streak line and the normal confetti.
- Confetti (36 pieces, 1.5 seconds, the six `confetti/*` colors) on every round card, once, with a medium tap and a short chime: a round card that comes back after a restart has none. A big celebration (90 pieces, Kai's streak pose, a success tap and the longer chime; round 5): the first round card of the day; on that card a streak of 3, 7, 14, 30, 60 or 100 days shows as a big number; and when this round's new words take the learner's learned words (learning + mastered) past a multiple of 50. Reduce Motion: no confetti.
- A swipe or a tap on the round card goes on. Two fast taps ask once. With nothing more today the card says so and does not move.
- What comes next: Kai's message (read from the server when the round ends, and again on the swipe), then the widget card (the server says it is open, and it was not shown today: the key `lockwords.widgetCardDay`), then the next round: the next piece of the server's last list, else the server's next round. A next round that cannot be loaded says so with Try again.
- Kai's message on the empty stack: big Kai, "Kai has a message for you", "Show message". Closing the chat starts the next round (or the widget card first).
- Nothing at all today: Kai and one line ("Your next words are being made. Come back soon." or "All done for today. See you tomorrow."). When Kai has a message, "Show message" is there too.
- Kept on the phone (`open-round.json`): the round, the rounds that wait, the log, and where the tab is (in a round, on the round card, Kai's message, the widget card). After a restart: the same place. A round card that says "nothing more today" is not kept: the tab reads the server again.
- The very first round (the onboarding practice) stays full screen. When it ends, the Review tab shows its round card. Left before its end, the tab opens it again full screen.

## Kai's message chat (round 4, 2026-12-05; app, R10)
- It has the text box with the mic. Typed or spoken text goes to Kai with the message; on a question it is the answer. A plan change asked for there ends with the "What changed" card, as in the Kai chat.
- `seen` is sent once each time the message's lines are shown (also for the `changed` message, which has the same id as its question).
- "OK 👍" closes the chat. "Yes, change them": Kai's line, then Kai waits for the change (every 2 seconds) and shows the `changed` message with its card and "Show my plan". "No, keep them": "OK, we keep going." 409 (closed before): the chat ends quietly.

## The Kai tab (round 5, 2026-12-05; server, R11)
- The opener is made by the first `POST /v1/kai/opener` of a review day; later calls that day give it back with no model call. Two calls at once make one opener.
- The kinds turn after the last opener's kind, even when that one was never answered. The opener avoids the word of the last opener when it has another.
- A word card on a word the learner does not have yet: its line is "Want to add **word** to your words?" (the card shows only "+ Add to my words", Figma KT2). A word they have keeps Kai's line. (Lead, 2026-12-05.) "Have" = a card in a deck that is not a later plan deck (`plan_state` null or `ready`). A word only in a skeleton or preparing plan deck is new: "+ Add to my words" adds it to Random words and removes its card from that plan deck (only a card never reviewed: stage 0, no swipe). The plan deck is one word shorter, with no refill. (Lead, 2026-12-06.)
- A quiz has no word card (it would show the answer). The fun fact and sentence openers carry the word card.
- Praise: the model's line is used only when its numbers are the server's (words learned, weeks since the first review, at least 1). Any other number gives the fixed line "You learned **N** words so far, like **a** and **b** 🎉".
- A text answers the opener only when the opener's line is Kai's newest line. A tap = the text is one of that line's buttons.
- A sentence turn calls the Use it judge, not Kai: Kai's lines are the judge's lines. Good: the judge's follow-up question as a button, then "Tell me more" / "Quiz me" to make 2. Not good: "Show me an example" / "Skip this word", and the line keeps asking for the sentence. A typed ask for an example is not judged: Kai answers and keeps asking.
- A good sentence that counted saves a `use_it` row (like Make a sentence). The word's card leaves today's round; a practice check of the round's fill may still ask it.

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
- **Round 5 (2026-12-05), replaces the line above:** a next round starts with the words of the round before (Hard first): a Hard word as its card (`practice: true` on a card item), a Got it word as a check (its card when no check type is left). Then the new words, then the fill. A swipe on a card shown again: Hard is a Hard, Got it and Too easy change nothing; Undo takes it back.
- A practice check never moves a word up. Right: nothing changes. Wrong: the same as Hard. A skip changes nothing, and the word does not come back as a card.
- A word is practiced with each of its two checks once a day at most.
- **Round 3 (2026-12-05):** a round that starts has at least 10 items. Fewer due and new words: practice checks of words seen before fill it, Hard words first. Nothing to practice: the round stays short. A round left in the middle is not filled again.
- **Round 3:** a word swiped Got it gets one practice check later in the same round, after at least 3 other items (at the end when fewer are left). Not after Hard or Too easy, and not in the learner's very first round. Undo of the Got it swipe takes the practice check away too.
- **Round 4 (2026-12-05):** at most 20 new words a day, or 2 × words a day if that is more (the first round counts). Then the next rounds are practice only, Hard words first, also from words seen before. The server tells the app with `newWordsDone` (now we practice) and `wordsMaking` (the next words are being made).

## Kai notices the level (round 2, 2026-12-03)
- After 20 new words that were mostly Too easy (8 or more) or mostly Hard (10 or more), Kai asks. Nothing changes yet.
- Yes: Kai watches the next 20 new words. Still the same: the server changes the decks that are not started, and Kai shows the "What changed" card. Not the same any more: Kai says nothing.
- No: Kai does not ask for 7 days. After a change Kai does not ask for 7 days either.
- Where: a line with Kai on "All cards done" ("Kai has something to say") and a dot on the Kai button in Decks. A tap opens the Kai chat with the message.
- **Round 4 (2026-12-05), server side** (the round-4 app asks with `?flow=2`; older builds keep the lines above): step 1 only tells and has one option, "OK 👍"; opening it is enough, and Kai watches the next 20 new words from then. Step 2 asks yes or no. Yes: the plan changes and the "What changed" card follows when the change is done (about half a minute); a change that failed says so, with no card. No: quiet for 7 days. Step 2 opened 3 times without an answer closes as a no. Text typed in the message chat goes to the Kai chat, with Kai's message as context; in step 2 it is the answer.

## The round (round 3, 2026-12-05)
- A round left in the middle opens where it was: another tab, the app in the background, the app closed, the phone restarted. Back on Review, the round is on screen at the next card. No Start screen, no "2 words left" screen. This holds until the round is finished, all day (a day starts at 04:00). The next day a new round starts.
- The phone keeps the open round (its items and where the learner is). The server stays the truth: an item the server no longer has (a removed word, a word swiped on another phone) is left out, and words made meanwhile join at the end. When none of the items still to do is on the server any more, Review home shows as usual.
- The very first round (the onboarding practice, full screen) is not kept: it has its own tutorial.
- "N words left" counts every item left: words and quick checks, practice included. One item on screen = one fewer. The progress bar counts the same items.
- Swipe stamps: GOT IT · LESS REVIEW (never a number of days: the server's spaced repetition decides them), HARD · GOES TO YOUR LOCK SCREEN (on Android: GOES TO YOUR HOME SCREEN), TOO EASY · A HARDER WORD COMES.

## Quick checks
- Any swipe on a quick check skips it. The stamp says SKIP in every direction.
- The question and every option are always shown in full (round 3). A text that does not fit gets one theme type step smaller, then at most a second step (option: 17 → 15 → 13; sentence: 28 → 22 → 17; word: 44 → 28 → 22). Still too long: more lines, the option box grows. Never cut. The same for every language.
- A right answer (practice or not), round 5: confetti over the whole screen (60 pieces from the card's answers up to the screen's edges, then down), 0.8 seconds, in the six `confetti/*` colors, with the green mark, a success tap and the short bright sound. A wrong answer: a soft warning tap, no sound, no confetti. The confetti never takes a touch and never slows the next item. Reduce Motion on: no confetti (the tap and sound still come).
- The play button (round 5): pick the meaning has it next to the word from the start; fill the gap shows it only after the answer, in the right option's row (on a wrong pick too). A tap on it says the word and does not go on.
- A swipe on a word card: a light tap, no sound. The Sounds and vibration switch off: no taps and no sounds anywhere.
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
- Every Kai chat has the translation switch at the top right. It starts on for A0, A1 and A2 (A2 since 2026-12-14). When it is on, each Kai line shows the learner's language under it. A tap option is one line only: with the switch on it is in the learner's language, with the switch off it is in the language they learn.
- In Make a sentence and every question about a word, an example Kai gives is always new: never the card's own example, never one given before for that word (round 2). The tap option "Show me an example" asks the server like a typed question; the app never shows the card's own example there. A typed ask for an example ("another example", also in the learner's own language) is a request too: it is not judged as a sentence, Kai gives a new example, and the word's level does not change.

## Profile
- No "Daily reminder" row and no "Voice" row in this version.
- Log in page: one illustration, "Log in", "So you never lose your progress.", three buttons. No progress bar, no deck.

## Not design: engineering
- Word sound: today the phone's own voice says the word, and the quality is low. Replace it with a better voice (ElevenLabs, Gemini or OpenAI speech), made once per word on the server and kept.
- Full right-to-left mirroring for Persian and Arabic is tech debt. This version only right-aligns the text.

## V3 (Hamid, 2026-12-08): motion, timing and what waits for what
The rules are in `docs/product.md` 7.0. These are the parts a picture cannot show. Figma V3: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl (look only).

### Onboarding
- "Making your plan": while one step waits, a soft light moves along its progress bar again and again (shimmer). Reduce Motion: no light.
- Kai greets by name once. The line after the name question goes on with the next question.
- Swipe lesson: the coach panel covers the bottom third. Its text types in letter by letter, with a gentle vibration at the start of each step.
- Streak card after the first round: the flame moves (a short flicker) and the number counts up from yesterday's streak to today's (0 → 1 on day 1). Text: "Day 1 done!" or "Great job!". Then the swipe or tap goes on (build 18: no commitment page).
- Commitment: on the plain screen, no card frame, no top bar. Three choices: 5, 10 or 15 days. Then the paywall when it exists; today it goes to Review.

### Review
- Top: progress bar + streak flame and number. Under it one row: Undo (left), "<deck name> deck" (middle, a link), speaker (right). Then the card, a bit lower than in V2. Under the card: the swipe help, with clear room between them.
- A tap on the deck name opens that deck's word list on top of the round. Closing it goes back to the same card.
- Speaker on: the word's sound plays on every swipe of a word card (not on quick checks or the round page). Speaker off: no word sound on swipe; a tap on a word's own play button still plays it. The setting is kept on the phone.
- Swipe labels show near the middle of the screen while the card moves, in reversed colors.
- The round Kai button on the card: a tap opens the Kai tab with the card's word as context. Kai types, then its first line offers: make a sentence, more examples, or a question (2 to 3 buttons). The first time the button shows, a green coach beside it says "Tap Kai to ask about this word" (build 18). Leaving the Kai tab and coming back to Review opens the same card.
- Practice: a right answer shows right (confetti, as in round 5) and then waits; the learner swipes to go on. A wrong answer shows the right one and the check stays until a swipe. "Swipe to skip" / "Swipe to go on" is gray text, not a button.
- Spell it: the word plays once at the start (play button to hear it again). Slots, one per letter; tiles under them with 2 to 4 spare letters. A tap on a tile fills the next slot; a tap on a filled slot gives its letter back. When all slots are full: right or wrong, then it waits for a swipe.
- Make a sentence (practice): write or record (the mic as in every chat). After sending, one small box: a short verdict and at most one short fix line. A good sentence: thumbs-up emojis float from the bottom to the top for about 1 second. Reduce Motion: none.
- Round page (every round after the first of the day): "Great job, <name>!", then planted and watered, big: a seed, the number, "planted"; a water drop, the number, "watered" (item 127, 2026-12-09; side by side, one alone in the middle, never a 0; no other text). "Swipe to continue" under the card. No Undo on it.
- Too easy after round 1: Kai's friendlier message says it watches and will adjust the next 10 cards; the learner's button is "Cool, I'll keep swiping". All hard: Kai asks if it should make the cards easier, in the same way.

### Decks
- The top band shrinks with the scroll into the small progress bar, in one smooth move (no jump). Scrolling back to the top opens it again.
- The deck type and picture never stay on "loading": data and pictures of the decks on screen are loaded ahead.

### Every Kai chat
- A new Kai message: a soft pop and a very light vibration (the Profile switch turns both off).
- The Kai tab: the opener is fetched before the tab is opened (when the app opens and after each round), so the tab shows it at once, with no typing dots for the opener.

### Widgets
- The app writes the next words and their pictures for the widget ahead of time, so a new widget shows a word at once, not after 5 to 6 seconds.
