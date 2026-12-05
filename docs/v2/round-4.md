# V2 round 4: endless review and Kai's message (2026-12-05)

Hamid asked for two changes after round 3. **Every round-4 session reads this file first**, then `docs/v2/round-3.md`, `docs/v2/round-2.md`, `docs/v2/README.md`, `docs/product.md`, `docs/v2/contract.md`, `docs/v2/behavior.md`, `docs/vocab-engine.md` and `docs/parallel-work.md`.

Hamid said to write this and start building (2026-12-05): there is no separate spec approval. His yes comes on the build. Each stream changes the lines of `docs/product.md`, `docs/v2/contract.md` and `docs/v2/behavior.md` that belong to its part, in its own PR. Nobody edits `docs/roadmap.md`: the lead session does that.

Decided by the lead session where Hamid left it open: marked **(lead)**.

## Hamid's words (2026-12-05, short)
> "Make the review tab kind of like an endless game. If you continue, you always add new words from the next deck. […] Always show 10 to 15 cards each round. At the end of the round, show a card that says, for example, you learned 3 words, reviewed 7 words. Swipe to continue. […] At each round we have a celebration: a big confetti, or sometimes this card shows a streak, 7 days or 4 days."

> "In the progress bar we don't show how many words are left, because we may show 2 or 3 cards for each word. […] We don't want to confuse people with the difference between word and card."

> "If they leave the app in the middle of a round, when they get back they see a word card. If they are at the end of it, they still see the card that shows their progress, and it says swipe to continue."

> "Show 'Kai has something to say' after you finish the round. It's not a card that you can swipe: no card, just Kai's picture on the background, 'Kai has something to say', and a button 'Show message'. The button goes to the chat, and Kai says everything. In a chat people can talk: say they want it a bit harder, or describe themselves."

> "No 'Later' link. Force them to see it. It's an aha moment for our app: users like that we customize it for them."

> "The first time, we just assure the user that we are watching: if it's too easy, we will adjust to their level. Then after the next 20 words, again 'Kai has a message for you', and this time Kai suggests: I believe the words are easy (or hard) for you, I want to adjust the level, do you want that? The user can say yes or no, or give their opinion."

## A. Endless review
### A1. Rounds of 10 to 15 cards
- The Review tab is **always the card stack**. There is no Start screen, no "All cards done" screen and no Continue button any more. **(lead)**
- Today's items are shown in **rounds of 10 to 15 cards** (a card = a word card or a quick check). The app cuts today's items into rounds: about 12 each, never more than 15. A last piece of fewer than 10 joins the round before it, if that round stays at 15 or less. **(lead)**
- A round ends with the **round card** (A2). A swipe on it starts the next round.
- When today's own items are done, the next round comes from `POST /v1/review/next` (practice of the round before, mixed with new words from the plan, filled up to 10). It already exists. A round never asks the server for the next round before the round card is swiped.
- **New words per day: up to 20, or 2 times the learner's "words a day" if that is more.** **(lead)** After that, the next rounds are **practice only** (Hard words first). The round card says: "That's all the new words for today. Now we practice."
- No new word is ready (the next deck is being made) and nothing to practice: the last round card says so and has no swipe ("Your next words are being made. Come back soon."). Nothing at all for today: "All done for today. See you tomorrow."

### A2. The round card
- The last card of every round. It looks like a word card (same size and place), with Kai.
- It shows **what this round did**, from the app's own count: **new words**, **words reviewed**, and **practice right** ("4 of 5"). One line each, big numbers.
- The **streak** line ("7 days in a row") when the streak is 2 days or more.
- At the bottom: **"Swipe to continue"**. A swipe in any direction, or a tap, starts the next round. Undo is not shown on the round card. **(lead)**
- The mid-round streak card (Figma A7) goes away: the streak lives on the round card.

### A3. A celebration every round
- Every round card comes in with **confetti** (bigger than the 0.45 s confetti of a right answer: about 1.5 s, from the top of the screen). **(lead)**
- **A big celebration** (more confetti, Kai in its "streak" pose, a short haptic): the first round of the day, a streak of 3, 7, 14, 30, 60 or 100 days, and every 50 words learned. **(lead)** Other rounds get the normal confetti. So it does not get boring.
- Reduce Motion on: no confetti. The card and the haptic stay.
- No new native package (as round 3, part H).

### A4. No "words left"
- At the top only the **progress bar** of this round. It fills as the round's cards go. There is **no "N words left" text**. This replaces round 3, part D.

### A5. Leaving and coming back
- Round 3, part B holds: the open round is kept on the phone and opens at the next card.
- Left on the round card: it opens on the **same round card** (no confetti again).
- Left on Kai's message (part B): it opens on Kai's message again.
- A new day starts a new round as today (04:00 cutoff).

### A6. What moves from the old screens
- The **widget setup card** (round 2) shows on the empty stack after a round card, with Kai behind, once a day at most, until it is set up or closed, as today. Kai's message (part B) comes first when both wait. **(lead)**
- The first-round tutorial stays as it is.
- Today's words and minutes (the old "All cards done" line) are not shown on Review. Profile has the memory diagram.

## B. Kai's message (too easy / too hard)
### B1. Where the learner sees it
- After the round card is swiped and Kai has a message, the next round does not start. The stack is empty: **Kai's picture on the background**, the line **"Kai has a message for you"**, and one button, **"Show message"**. It is not a card and it cannot be swiped. **There is no "Later".**
- "Show message" opens the Kai chat with the message. When the chat is closed, the **next round starts** straight away (no Start screen).
- The dot on the Kai button in Decks stays, as a second way in.
- A message is shown only between rounds, never in the middle of one.

### B2. Two steps (this replaces round 2, part 7)
The server still counts swipes on new words in windows of 20: Easy = 8 or more Too easy, Hard = 10 or more Hard (round 2).
- **Step 1 (after 20 words, a sign):** Kai only **tells**. Nothing changes and there is no yes or no.
  - Easy: "I see these words are **easy** for you. I'm watching your next **20** words. If they are still easy, I'll make your decks fit your level."
  - Hard: the same with "hard".
  - One reply button: "OK 👍". The learner can also type (B3).
  - Opening the message = seen. The server starts watching the next 20 words from then.
- **Step 2 (the next 20 words, the same sign):** "Kai has a message for you" again. Kai **asks**:
  - Easy: "Your words are still **easy** for you. I want to make your decks **harder** to fit your level. Shall I?"
  - Hard: "…still **hard**… make your decks **easier**…"
  - Buttons: "Yes, change them" · "No, keep them". The learner can also type (B3).
  - Yes: the plan is changed (the same job as "Change my plan": only decks that are not started) and Kai shows the "What changed" card and "Show my plan", as today.
  - No: "OK, we keep going." Kai does not ask again for 7 days.
- **The sign is gone after the next 20 words:** Kai says nothing, and the count starts again.
- **Step 2 opened but not answered** (the chat was closed): it shows again after the next round, **at most 3 times**. Then it closes as a "No" (quiet for 7 days). **(lead)** So a message can never block later checks (the round-2 bug: an unanswered question stopped every later check).
- **Step 1 never needs an answer**, so it is done when it is opened.

### B3. The learner can talk
- The message chat has the **text box** (and the mic) like every Kai chat.
- Text typed there goes to Kai's plan chat (the "Change my plan" ability of stream H), with what Kai just said as context. So "a bit harder, but only the work words" or "I'm C1, I work in finance" changes the plan as in the Kai chat.
- Typing in step 2 counts as the answer: the message is closed, and Kai's reply in the chat does the rest.

### B4. Old app builds
- TestFlight builds 2 to 4, the Android APK and V1 talk to the same live server. They keep **the round-2 flow** (step 1 asks, step 2 changes). The new flow is only for an app that asks for it: `GET /v1/kai/notice?flow=2` and the new answer route. **(lead)**

## Order (most important first)
1. B: Kai's message (a learner who never sees it never gets the right level).
2. A1, A2, A4, A5: rounds, the round card, no counter, coming back.
3. A3: celebrations.
4. A6: the widget card's new place.

## Streams of round 4
One stream = one session = one worktree = one PR into `v2`. Quick check per PR as in `docs/v2/README.md`. No Maestro pass per PR: the full tests run on the joined build. Merge your own PR when its GitHub checks are green; never `--auto`, never red. Every server change keeps the builds that are out working.

| Stream | Builds | Owns |
|---|---|---|
| **R9. Server** | The daily cap of new words in `POST /v1/review/next` (A1). Kai's message flow 2 (B2, B4): `?flow=2`, step 1 seen, step 2 asked, the 3-times rule, typed text handed to the plan chat (B3). Migration if needed (add-only). | `apps/server/src/review/`, `apps/server/src/kai/notice*.ts`, `apps/server/src/kai/script.ts` (notice lines only), their tests, migrations |
| **R10. App** | Review tab as the stack, rounds of 10 to 15, the round card, celebrations, no counter, coming back (A); Kai's message on the empty stack and its chat with the text box, back into the next round (B1, B3); the widget card's new place (A6). The new screens in the V2 Figma file first. | `apps/mobile/src/review/`, `apps/mobile/src/app/review/`, `apps/mobile/src/app/(tabs)/review.tsx` |

- **R10 builds against the contract in this file.** It does not wait for R9: it uses the current routes and adds `?flow=2` and the new answer route as R9 writes them in `docs/v2/contract.md`. R9 merges first; R10 merges `origin/v2` before its PR.
- **Figma first (R10):** add to the V2 file (`iuEbG8tNDzl5Hkc6eoWxFW`) the round card (normal, big celebration, "now we practice", "come back soon"), Kai's message on the empty stack, and the message chat with the text box. Send the pictures to the lead session, then build. Do not wait for an answer.
- Shared files as in round 3: `apps/server/src/db/schema.ts` and `drizzle/`, `apps/server/src/app.ts`, `apps/mobile/src/api/client.ts`, the i18n files (add your keys; `npm run i18n:translate` for all 20 languages), `openapi.json` and `schema.ts` (made again, never merged by hand).
- Tests of a rule that changed here (the "All cards done" screen, Continue, the Start button, "N words left", the mid-round streak card, the round-2 notice flow in the app) are replaced by tests of the new rule and listed under `Tests replaced:` in the PR.
- The round-3 test session may still merge fixes into the same review files. Merge `origin/v2` often.
