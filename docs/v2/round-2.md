# V2 round 2: Hamid's changes after his first look (2026-12-03)

Hamid used TestFlight build 2 and asked for these changes. **Every round-2 session reads this file first**, then `docs/v2/README.md` (the branch rule and the process still hold), `docs/product.md`, `docs/v2/contract.md`, `docs/v2/behavior.md` and `docs/parallel-work.md`.

Each stream changes the lines of `docs/product.md`, `docs/v2/contract.md` and `docs/v2/behavior.md` that belong to its own part, in its own PR, so they say what this file says. Nobody edits `docs/roadmap.md`: the lead session does that once at the end.

## Hamid's words (2026-12-03)
> "When the translation toggle is on in onboarding, when you are making your plan, you have to write it in their mother tongue, like the option I told you. Some of the elements like options, like menu, should be either in original text or in mother tongue. So we don't want to have two lines for it."

> "It's very important to have a picture for all decks. […] I don't want to generate thumbnails because it can take time. But it's up to you if you can do it in parallel […] I would prefer to have a thumbnail for all of them."

> "When the user makes a sentence and asks for a new example […] you shouldn't give the same example that you gave already on the back of the card. […] If users ask for an example and more examples, you always have to come up with a new example."

> "In the Decks tab, when I go inside the deck […] the card of each word is very large and the picture does not fit, and the ratio is not correct. […] Use exactly the same ratio and same size of the card you use in the review, but just remove the Make a sentence button."

> "For those decks that we didn't start yet, the chain of green squares should be gray squares. […] When we review once, they turn green."

> "Instead of learning five new words, it's better to have Continue. Just continue. Next round, and it always can go to the next round. But each round you always have to put practice for the previous round. If it was hard, put practice. If it was easy, put practice. […] User can keep practicing as much as they want. […] Right now we have 2 practices. You can show those practices for each word, on the same day."

> "For Kai, after 20 words, you show a message: I feel these words are easy for you, or hard for you, and ask a question. […] You have to show options in the chat. But don't change anything. Kai can say: OK, I'm watching you for the next 20 words. If I see the words are easy for you, I will adjust your decks to match your level. So make it two levels, not just one."

> "In the chat, one of the questions you have to ask is: what's your goal for learning the language? What do you want to get in the next 3 or 6 months? […] 'Pitch to investors with confidence, then reach C2': I picked 'pitch to investors' for the first deck, but it's not my whole goal. So you shouldn't write it under the progress bar."

Decided by the lead session where Hamid left it open: marked **(lead)** below.

## 1. One line, never two (onboarding and every chat)
- Rule: a button, a tap option, a menu row and a status step is **one line**. With the translation switch on it is in the learner's own language. With the switch off it is in the language they learn.
- Kai's spoken bubbles keep both (the line, and its translation under it while the switch is on). That did not change.
- **"Making your plan"**: its title and its 4 to 5 steps are status steps. Switch on → the learner's own language only.
- Check the plan box ("Your plan is ready"), the plan pop-up and their two buttons for the same rule.

## 2. A picture on every deck
- `PlanDeck.pictureUrl` is **always there**, from the first `GET /v1/plan`, for every deck of every kind. The app never draws a deck row without a picture.
- **Template decks:** every deck of the 9 English templates gets one picture, made once and kept with the template (about 360 pictures). Same look as today's deck pictures. Made with the saved OpenAI key; the stream says in its PR what it cost.
- **A tailored deck** whose topic is still the template deck's topic keeps the template picture.
- **A deck that is only this learner's** (a new topic from tailoring, a Kai plan change, an own deck, a single-word deck, a plan made without a template): it gets the **closest ready picture** at once (pick by topic from the picture library, no model call that the learner waits for). **(lead)** Then its own picture is drawn in the background, in parallel with the words, and takes the place of the first one. If the drawing fails, the closest picture stays.
- The prepared decks keep working as today (their word pictures are a different thing).
- "Making your plan" must not get slower because of this.

## 3. "Give me an example" is always new
- In Make a sentence (and every Kai chat about a word), an example Kai gives is never the example on the back of the card and never an example Kai already gave for that word, in this chat or an earlier one.
- The server keeps the examples it gave per card and checks the new one against them and the card's own example before it answers. If the model repeats one, ask again (at most twice), then send the best new one.

## 4. The word card inside a deck
- The card that opens from a word on the deck page is **the review card's back side: the same component, the same size, the same ratio, the same picture crop.** Only the "Make a sentence" button is not there. Still no flip and no swipe; the X closes it.
- This replaces "as big as the screen allows" in `docs/product.md` and `docs/v2/behavior.md`.

## 5. Gray squares for a deck that is not started
- On a deck row, the squares of a word that was never reviewed are **gray**. A word turns green after its first review (stage 1 and up, as on the review card).
- A deck that is not started is therefore all gray.

## 6. Review: Continue, and practice on the same day
The first round of the day does not change: the words due today, then today's new words (5, 10 or 15).

**"Continue" replaces "Learn 5 more words".**
- "All cards done" has one main button: **Continue**. It starts the next round. The learner can do this again and again.
- **A next round holds:**
  1. **Practice of the round before:** one quick check for every word of that round that was swiped Got it or Hard, or answered. Hard words first.
  2. **5 new words**, in plan order. A spare word that took the place of a Too easy word waits at the end of its deck (Hamid, 2026-12-14; it came first before).
  The items are mixed: about 2 practice checks, then a new word, and so on. **(lead)**
- **Practice per word and day:** a word has two quick checks (pick the meaning, fill the gap). On one day a word can be practiced with each of them once. The type it did not have today comes first. A word that had both today is not practiced again that day.
- **Practice never moves a word up.** A right answer changes nothing (a word still moves once a day). A wrong answer is the same as Hard: stage 1, back tomorrow, on the lock screen. A skip changes nothing. **(lead)**
- **When no new word is ready** (the next deck is still being prepared): the round is practice only. When there is no practice left either, "All cards done" shows "New words are being prepared" and no Continue button. **(lead)**
- Too easy does not change: the word leaves the deck and a spare word takes its place. **(lead; Hamid started to change it and said "forget it")**
- **Quick checks among due words: 1 in every 3 items** (was 1 in 5). **(lead)** The first round of a new learner keeps its exactly 2 checks.
- Words a day still means the new words of the first round. Each Continue adds 5.

**Contract**
- `Round` gets `"canContinue": true | false`. `canLearnMore` stays for the app builds that are out (TestFlight build 2, V1).
- `POST /v1/review/next` (no body) → `Round`: the next round as above. Asking again before the round is finished gives the same round back.
- `POST /v1/review/more` stays and works as today for the old builds.
- A practice item is a normal `{ "kind": "check", "check": QuickCheck, "card": ReviewCard }` with `"practice": true` on the item. A skipped practice check does **not** come back as a card.
- `POST /v1/checks/{id}/answer` for a practice check: `stage` is the stage after the answer (unchanged when right, 1 when wrong).
- Undo works on a practice answer as on every check answer.
- `GET /v1/review/home`: after the first round of the day is done, `newCount` and `dueCount` are 0 and `"canContinue"` says whether Continue has something. Review home then shows "Continue" in place of "Start".

## 7. Kai notices when the words are too easy or too hard (two steps)
**Changed by batch 0 (2026-12-08) and build 18 (2026-12-09, item 115).** The rule now is in `docs/product.md` 7.2 "Kai notices the level": the last 20 swipes on new words; too easy = 8 or more Too easy and at most 2 Hard; too hard = 10 or more Hard; never before 20 swipes; old swipes (14 days) and swipes of a quiet time do not count; quiet for 7 days after Kai spoke; no plan change. The lines below are the round 2 story.
- The server counts the learner's swipes on **new words** in windows of 20.
- **Easy:** 8 or more of the 20 were Too easy. **Hard:** 10 or more of the 20 were Hard. **(lead)**
- **Step 1, after 20 words:** Kai asks. Nothing changes.
  - Easy: "I feel these words are **easy** for you. Is that right?" Options: "Yes, too easy" · "No, they're fine".
  - Hard: "I feel these words are **hard** for you. Is that right?" Options: "Yes, too hard" · "No, they're fine".
  - Yes → "OK. I'll watch your next 20 words. If they are still easy, I'll change your decks to match your level." (hard: "…still hard…")
  - No → "OK, we keep going." The count starts again and Kai does not ask for 7 days.
- **Step 2, after the next 20 words:** if the same sign is still there, the server changes the plan (the same work as "Change my plan": only decks that are not started; harder or easier) and Kai tells the learner with the "What changed" card and "Show my plan". If the sign is gone, Kai says nothing and the count starts again.
- After a change Kai does not ask again for 7 days.
- **Where the learner sees it:** a line with Kai on "All cards done" ("Kai has something to say") and a dot on the round Kai button in Decks. A tap on either opens the Kai chat with the message. The usual chat rules hold: short bubbles, bold key words, the translation switch, options in one language only.

**Contract**
- `GET /v1/kai/notice` → `{ "notice": null }` or
```json
{ "notice": {
    "id": "uuid", "kind": "easy | hard", "step": 1,
    "lines": [ { "text": "…", "translation?": "…" } ],
    "options?": [ { "key": "yes | no", "text": "…", "translation?": "…" } ],
    "changed?": [ "…" ]            // step 2 only: the lines of the "What changed" card
} }
```
- `POST /v1/kai/notice/{id}/answer` `{ "key": "yes | no" }` → `{ "lines": [ … ] }` (step 1). The notice is then closed.
- `POST /v1/kai/notice/{id}/seen` → 204 (step 2: the learner saw the card).
- The fixed lines are keys of the Kai script (`GET /v1/kai/script`), translated once per language like the others.

## 8. The goal question and the line under the progress bar
- In the onboarding chat Kai **always** asks one goal question, in its own words for this learner: what they want to reach with the language in the next 3 to 6 months. It is one of the 2 to 4 questions (still never more than 4, and the name comes before them).
- `answers` gets `"goal?"`: the learner's answer in short.
- **The sentence on the plan band (`Plan.sentence`) is written from the goal answer, the goal picked before the chat, the level and the date. It never uses `firstWords`** (what the learner wants to learn first). `firstWords` only shapes the first decks.
- If the learner gives no date, the sentence has no date and Kai does not push for one. **(lead)**
- Examples: "Grow your English to C2." · "Ready for your IELTS on 14 March." · "Talk with clients without stress."

## Streams of round 2
One stream = one session = one worktree = one PR into `v2`. Quick check per PR as in `docs/v2/README.md` (unit and component tests, typecheck, lint, one look on the simulator when the app changed). No Maestro pass per PR: the full tests run tonight on the joined build. Merge your own PR into `v2` when its GitHub checks are green; never `--auto`, never red.

| Stream | Builds | Owns |
|---|---|---|
| **R1. Review rules (server)** | Parts 6 and 7 on the server | `apps/server/src/review/`, a new `apps/server/src/kai/notice*`, their tests and migrations |
| **R2. Review and Decks screens (app)** | Parts 4, 5, 6 and 7 in the app | `apps/mobile/src/review/`, `apps/mobile/src/app/review/`, `apps/mobile/src/decks/`, `apps/mobile/src/app/deck/`, `apps/mobile/src/app/(tabs)/` |
| **R3. Deck pictures (server)** | Part 2 | `apps/server/src/templates/`, `apps/server/templates/`, `apps/server/src/plan/`, picture scripts |
| **R4. Onboarding and Kai** | Parts 1, 3 and 8 | `apps/mobile/src/app/onboarding/`, `apps/mobile/src/onboarding/`, `apps/server/src/kai/onboarding*`, the Make a sentence chat on the server, the plan sentence (one small edit in `apps/server/src/plan/`, agreed with R3: R4 touches only the sentence code) |

Shared files: `apps/server/src/db/schema.ts` and `drizzle/` (make your migration again on top of `v2` if another one landed first), `apps/server/src/app.ts`, `apps/mobile/src/api/client.ts`, the i18n files (add your keys; `npm run i18n:translate` for the 20 languages), `openapi.json` and `schema.ts` (made again, never merged by hand).

The app builds that are out (TestFlight build 2, the V1 app) talk to the same live server: every server change keeps them working.

Tests of a rule that changed here ("Learn 5 more words", 1 in 5, "as big as the screen allows", the sentence from `firstWords`) are replaced by tests of the new rule and listed under `Tests replaced:` in the PR.
