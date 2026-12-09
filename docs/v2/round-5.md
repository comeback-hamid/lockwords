# V2 round 5: the Kai tab and a livelier app (2026-12-05)

Hamid asked for these changes after round 4. **Every round-5 session reads this file first**, then `docs/v2/round-4.md`, `docs/v2/round-3.md`, `docs/v2/README.md`, `docs/product.md`, `docs/v2/contract.md`, `docs/v2/behavior.md`, `docs/vocab-engine.md` and `docs/parallel-work.md`.

Hamid approved the Kai tab plan (part A) and said to build it all (2026-12-05). **Figma first** (the V2 file `iuEbG8tNDzl5Hkc6eoWxFW`, in the current V2 look; the V3 "paper notebook" style is for later and not decided), then build. No approval step on the Figma pictures: send them to the lead session and go on. Each stream changes the lines of `docs/product.md`, `docs/v2/contract.md` and `docs/v2/behavior.md` for its own part, in its own PR. Nobody edits `docs/roadmap.md`: the lead session does that.

Decided by the lead session where Hamid left it open: marked **(lead)**.

## Hamid's words (2026-12-05, short)
> "The V3 is for later. We are not decided on it 100%, so we continue with suggestion B. Let's first design in Figma and then develop it."

> "Change it to 'make your own deck'. When people touch that, they shouldn't wait one second for the dots that show Kai is typing. Kai has to send the message right away: what word you want to add."

> "Add some vibration, small vibration in different parts of the app, or short sounds, to make the app more live and interactive, especially when Kai types something. A very gentle vibration. Or for celebration."

> "The practice celebration is very small, inside the card. It should cover the whole screen, a bit bigger, more colorful confetti. Short and fast, with a gentle vibration."

> "Practice should be able to play the pronunciation of the word. The play button should be there."

> "When the user swipes a word, easy or hard, show it in the next round: either a practice of the word or the word card itself."

> "In the deck list, a roundish frame around the picture of each deck. Design it in Figma, then implement it. No need for my approval."

## A. The Kai tab (approved plan, option B: the V2 look)
### A1. The tabs
- Three tabs: **Decks · Review · Kai**. The app still opens on Review.
- **Profile** leaves the tab bar: a round button at the top right of the Kai tab opens it (the same Profile page, with a back arrow).
- The Kai tab icon gets a **dot** when Kai has something new: an unanswered opener, or Kai's message after a round (round 4).
- The round Kai button on Decks goes away. Old links to `/kai` open the Kai tab. **(lead)**

### A2. One chat
- The Kai tab is **one long chat** that keeps its history (the learner scrolls up for older days). It does everything the Kai chat does today: change my plan, make your own deck, add a word, ask a question. **(lead)**
- **Kai's message after a round** (round 4) stays as it is: forced, on the empty Review stack. "Show message" opens it in the Kai tab; closing it (the back arrow or the Review tab) starts the next round.

### A3. Kai talks first: one opener at a time
- The tab never opens empty. **Kai shows one opener and waits** for an answer.
- Openers **never stack up**. An unanswered opener is **replaced** by the next day's one (the old bubble is removed, not kept). At most one opener a day (04:00 cutoff). **(lead)**
- Openers use the learner's own words: today's words, Hard words, words from their decks.
- Kinds (the server picks one a day and rotates them):
  - **Fun fact** about a word ("*deadline* first meant a line around a prison yard…").
  - **"Do you know *postpone*?"** with tap answers.
  - **Praise with real numbers** ("You learned 86 words in 4 weeks, like *negotiate* and *deadline*"). Numbers come from the server's counts, never made up by the model.
  - **"Make a sentence with *negotiate*"**: Kai fixes it. A good sentence **counts as a review** of that word (the same result as a Got it in the round). **(lead)**
  - **"Did you hear a new word today? Tell me and I'll add it."**
- Every opener has **tap buttons**, so the learner can answer without typing.
- Openers are made **once a day per learner**, with a fast model, when the tab is first opened that day (not in the background for every learner). **(lead)**

### A4. Kai keeps the talk going
- When the learner answers, Kai replies naturally, like ChatGPT or Claude, and **every reply ends with something to answer**: a question or 2 to 3 tap buttons. Example path: fun fact → "Do you know *postpone*?" → quick quiz → praise → "Want to try a sentence?"
- The learner can always leave. Nothing here is forced.
- A daily limit on chat turns as today (the cost limits of round 1 hold).

### A5. Adding words and decks, easy to find
- (Changed 2026-12-09, build 12 item 94: the two buttons are gone, Kai teaches both in the chat. See `docs/product.md` 7.3a.) **Two buttons always there**, in one row right above the text box: **"+ Add a word"** and **"+ Make your own deck"**.
- A tap shows **Kai's question at once**, with **no typing dots**: "Which word do you want to add?" / "What should your deck be about?" These lines are fixed text in the app (20 languages), not a model call. **(lead)**
- **"+ Add to my words"** under every word Kai explains: in answers, fun facts and openers. One tap adds it ("Random words · <month>" as today).
- **A clear result:**
  - an added word shows a small word card: "Added to My words. It comes in your next round."
  - a new deck shows a deck card with **Open deck**.
- The text box hint: **"Ask Kai or add a word…"**.
- The Decks tab gets **"+ New deck"** at the end of the list. It opens the Kai tab with "Make your own deck" started.

### A6. Counting
- Events: Kai tab opened, opener shown, opener answered, word added from the chat, deck made from the chat. **(lead)** We decide what comes next from these.

### A7. Later (not in round 5)
- Speaking with Kai (a "Speak" button in the same row).
- Add from a photo or a pasted text.
- "The difference between two words" as a daily opener (Kai explains it today when asked).

## B. Haptics and sounds
- Gentle feedback across the app. **(lead)** the list:
  - **Kai's message comes in** (each new Kai bubble, in every chat): a very light tap and a soft short "pop".
  - **A swipe** in a round (Got it, Hard, Too easy): a light tap. No sound (swipes are fast).
  - **A right answer** in a quick check: a success tap and a short bright sound. **A wrong answer:** a soft warning tap, no sound.
  - **The round card**: a medium tap and a short chime. **A big celebration**: a success tap and a longer chime.
  - **Buttons that add something** (Add to my words, a deck made): a light tap.
- **Gentle means:** iOS's light and soft impact styles, never a long buzz. `Vibration.vibrate` is replaced everywhere. This needs **`expo-haptics`** (a native package): the plain `Vibration` API on iOS can only make one strong buzz. **(lead)** A new native build comes anyway with each TestFlight build.
- **Sounds** are made by us (short soft tones, under 0.4 s, no outside sound files), played with `expo-audio` (already in the app). They follow the phone's silent switch: no sound when the phone is silent. **(lead)**
- **Profile → "Sounds and vibration"**: one switch, on by default. **(lead)**
- Reduce Motion does not turn off haptics; the switch does.

## C. Practice: bigger celebration and the word's sound
- **A right answer in a quick check: confetti over the whole screen**, not inside the card. More colorful (the theme's bright colors, at least 5), short and fast (about 0.8 s), with the success tap (part B). It never covers the next button for long or slows the next item. Reduce Motion on: no confetti. No new package for the confetti (it stays JS). **(lead)**
- **A play button on every quick check**: the same speaker as on the word card (the server's word sound, the phone's voice as a fallback). It is placed so it does not give the answer away: on a check that asks for the meaning, it plays the word; on a check whose answer is the word itself (pick the word, fill the gap), it shows only **after** the answer. **(lead)**

## D. Swiped words come back in the next round
- Every word swiped **Got it** or **Hard** in a round comes back **once in the next round**, as a **practice check** or as **its word card again**. **(lead)** which one:
  - **Hard** → its word card again (to learn it), and a practice check when it has one left today.
  - **Got it** → a practice check; its word card if no check kind is left today.
- **Too easy** does not change: the word leaves and a harder one comes (round 2).
- In the same round: round 3, part G holds (a Got it word gets one practice check later in the round, after 3 other items). A word that had its practice in this round still comes back in the next round. **(lead)**
- A card shown again is practice: it does **not** move the word's stage. A Hard swipe on it counts as Hard; Got it changes nothing (round 2 practice rule).
- The next round is still 10 to 15 cards (round 4). Words coming back go first, Hard first; the rest is filled as today.

## E. A round frame around deck pictures
- In the Decks list, each deck's picture sits in a **round-cornered frame** (a thin border in the theme's line color, a little padding, a soft corner radius from the theme). Figma first, then build, no approval step.
- The same frame on the deck page's top picture, so they match. **(lead)**

## Order (most important first)
1. D: words come back (it changes learning).
2. A: the Kai tab.
3. C and B: the practice celebration, the play button, haptics and sounds.
4. E: the deck picture frame.

## Streams of round 5
One stream = one session = one worktree = one PR into `v2` (a stream may split into 2 PRs if it passes ~10 tasks). Quick check per PR as in `docs/v2/README.md`. No Maestro pass per PR: the full tests run on the joined build. Merge your own PR when its GitHub checks are green; never `--auto`, never red. Every server change keeps the builds that are out working (TestFlight builds 2 to 5, the Android APK, V1).

| Stream | Builds | Owns |
|---|---|---|
| **R11. Server** | D (words come back in the next round); the Kai tab's server side: the daily opener (one at a time, replaced next day, kinds, real numbers), replies that always end with a question or options, "Add to my words" from a reply, a sentence that counts as a review, the events (A3 to A6). Migration if needed (add-only). Writes the routes into `docs/v2/contract.md` first, in a small first PR, so R12 can build on them. | `apps/server/src/review/`, `apps/server/src/kai/` (not `notice*.ts` unless needed), `apps/server/src/kai/script.ts`, their tests, migrations |
| **R12. Kai tab (app)** | A in the app: Figma first (the Kai tab, the add buttons and cards, "+ New deck"), then the tab bar, Profile button, the one chat, openers with tap buttons, the add row with Kai's instant question, "+ Add to my words", the word and deck cards, Decks "+ New deck"; and E (the deck picture frame) | `apps/mobile/src/app/(tabs)/`, `apps/mobile/src/app/kai.tsx`, `apps/mobile/src/components/chat/`, `apps/mobile/src/decks/`, `apps/mobile/src/app/deck/`, `apps/mobile/src/profile/` |
| **R13. Feel (app)** | B and C: a small `src/feel/` module (`tap('light'|'soft'|'medium'|'success'|'warning')`, `play('pop'|'right'|'round'|'big')`, the Sounds and vibration switch), the sound files, `expo-haptics`; the full-screen confetti and the play button on quick checks; wires the feedback into Review and the round card. R12 calls `src/feel/` for Kai's bubbles. Figma: the quick check with the play button, the full-screen confetti. | `apps/mobile/src/feel/` (new), `apps/mobile/src/review/`, `apps/mobile/src/app/review/`, `apps/mobile/assets/sounds/` (new) |

- **R13 merges `src/feel/` first** in a small PR (the module, the switch value, the package), so R12 can call it. The Profile row for the switch is added by R12 (it owns Profile), reading R13's setting.
- **R12 builds against R11's contract** as it is written in `docs/v2/contract.md`; it does not wait for R11's code. R11 merges first; R12 merges `origin/v2` before its PR.
- Shared files as in round 4: `apps/server/src/db/schema.ts` and `drizzle/`, `apps/server/src/app.ts`, `apps/mobile/src/api/client.ts`, the i18n files (add your keys; `npm run i18n:translate` for all 20 languages), `openapi.json` and `schema.ts` (made again, never merged by hand), `apps/mobile/package.json` (only R13 adds a package).
- Tests of a rule that changed here (the Profile tab, the Decks Kai button, `Vibration.vibrate`, the in-card confetti, the next round's make-up) are replaced by tests of the new rule and listed under `Tests replaced:` in the PR.
- Heavy runs (iOS builds, Maestro, Android builds) take the lock: `L=/tmp/lockwords-heavy.lock; until mkdir $L 2>/dev/null; do sleep 30; done; <run>; rmdir $L`.
