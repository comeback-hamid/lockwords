# V2 round 3: Hamid's fixes after testers used it (2026-12-05)

Hamid gave the V2 build to some people and used the Android APK. He asked for these fixes and changes. **Every round-3 session reads this file first**, then `docs/v2/round-2.md`, `docs/v2/README.md`, `docs/product.md`, `docs/v2/contract.md`, `docs/v2/behavior.md`, `docs/vocab-engine.md` and `docs/parallel-work.md`.

Each stream changes the lines of `docs/product.md`, `docs/v2/contract.md` and `docs/v2/behavior.md` that belong to its own part, in its own PR. Nobody edits `docs/roadmap.md`: the lead session does that at the end.

Decided by the lead session where Hamid left it open: marked **(lead)**.

## Hamid's words (2026-12-05, short)
> "One person was advanced level, and you show words like *think*, very basic words. […] Another person was so satisfied. So it could be a bug that is not always appearing. Please double check it. […] Even before showing it to users, you can have an eval to make sure that this level is good for users, and you can add a step in the app."

> "If I leave the review page in the middle […] close the app or go to another tab, you shouldn't show the Start button. You have to keep it in the middle of reviewing and show the cards. […] If you are still showing 1 word, 2 words, it is not good. We already discussed that: you at least have to show 10 words."

> "Count practice as a card. I saw you say 1 word left, but I practiced at least 2 or 3 more cards."

> "Practice can be a bit funnier. For example, confetti after the user answers right, on the picture on the screen."

> "I see humans a lot in the illustrations. […] Use humans, for sure, when it's about two people talking. But use fewer humans, so the deck and card pictures look different from each other."

> "In the quiz, when the text is too long, you don't show the whole text. Make the font smaller, but only one or two sizes. Don't make it very small."

> "I still believe we could have more practice. Practice is engaging. Especially when users say something is easy, we can have practice for that."

> "When I swipe right you always say *back in 3 days*. Based on SRS it may be 2 or 7 days. Say *less review*. And swipe left: *goes to lock screen* is good."

## Order (most important first)
1. **Words at the wrong level** (part A). A wrong word list breaks the whole app.
2. **A left round opens where it was** (part B).
3. **Never a round of 1 or 2** (part C).
4. **The counter counts practice** (part D).
5. **Swipe stamps** (part E).
6. **Long quiz text** (part F).
7. **More practice** (part G).
8. **Confetti** (part H).
9. **Fewer people in pictures** (part I).

## A. The words fit the learner's level
- **Find the bug first.** Look at the live plans of advanced learners (C1 and up, and B2): which template, which decks, which words. Find how a basic word like "think" got into an advanced plan. Possible places: the level the app sends after the word test, the template picked for the level, a tailored deck, a deck made without a template, spare words, Kai's plan change, the easy band. Say the cause in the PR, without any learner's own data.
- **Fix the cause.** Then a **level check** on the server runs on every deck before the learner sees it: every word is checked against the learner's level (the frequency rank of `docs/vocab-engine.md`, and a judge model for phrases). A word that is too easy for the level is swapped for a spare word of the deck, or a new one. Template decks are checked once, when they are made; tailored and own decks every time.
- **A step in the app:** "Making your plan" gets one status step: **"Checking the words fit your level"**, shown while the check runs (one line, in the learner's own language when the translation switch is on, part 1 of round 2). "Making your plan" must not get much slower: the check of the first deck runs while the other steps show. **(lead)**
- **An eval before users see it:** a script makes plans for test learners at every level (A1 to C2, with and without a goal like IELTS or work) and scores every deck for level fit with a judge model. It writes a short report. It runs before each release and on every change to the word making. The bar: no word of an advanced plan is in the 2,000 most common words, unless the deck's topic needs it; average level fit 4 of 5 or more. **(lead)** The 9 English templates are scored now, and a deck under the bar is made again.

## B. A left round opens where it was
- The learner leaves a round in the middle: another tab, the app in the background, the app closed, the phone restarted. When they come back to Review, **the round is on screen at the next card**. No Start screen, no "2 words left" screen.
- This holds until the round is finished, all day. The next day a new round starts as today.
- The app keeps the open round (its items and where the learner is) on the phone. The server stays the truth: items that the server no longer has (a word removed, a word swiped on another phone) are left out, and words made meanwhile join at the end, as today.

## C. Never a round of 1 or 2
- A round that starts (the first round of the day, or Continue) has **at least 10 items**. When the due and new words are fewer, the server adds practice checks (part G) of words the learner has seen, hard words first, up to 10. **(lead)**
- Only when there is nothing to practice at all is a round shorter. A learner on day 1 always has their 10 or more new words.
- A round left in the middle (part B) is not filled up: it just goes on.

## D. The counter counts every item
- "N words left" counts **every item left: words and quick checks**, practice included. One card on screen = one fewer. This replaces the rule of Figma O12a (counts words only).
- The progress bar already counts items: the two now agree.

## E. Swipe stamps
- Swipe right (Got it): the stamp note is **"LESS REVIEW"**, never a number of days. The number of days comes from the server's spaced repetition and changes, so the app does not show it.
- Swipe left (Hard): stays **"GOES TO YOUR LOCK SCREEN"** (on Android: "home screen", as the other Android texts).
- All 20 languages.

## F. Long text in a quick check
- A quick check's question and its options are always shown in full.
- When a text does not fit, its font gets **one step smaller, then at most a second step**: from the theme's type sizes, never a size made up. If it still does not fit at two steps smaller, it goes to more lines (the option box grows). It is never cut and never smaller than two steps. **(lead)**
- The same rule for every language (Persian and other long scripts included).

## G. More practice
- **In the same round:** every word swiped **Got it** in a round gets one practice check later in that round, after at least 3 other items. **(lead)** This is how "easy" words get practice. The practice rules of round 2 still hold: a right answer changes nothing, a wrong answer is Hard, two check kinds per word a day.
- **Too easy** does not change: the word leaves and a harder one comes (Hamid, round 2).
- Practice also fills short rounds (part C).
- Quick checks among due words stay 1 in every 3.

## H. Confetti on a right answer
- A right answer in a quick check (practice or not): a short burst of confetti over the picture on the screen, about 1 second, with the green mark. The haptic tap stays. **(lead)**
- In the theme's colors. It never covers the next button or slows the next item. Reduce Motion on: no confetti.
- No new native package. If a JS-only way is not good enough, say so in the PR and use the simplest one that needs no new dev build.

## I. Fewer people in pictures
- The picture prompts (deck pictures and word pictures) say: **show a person only when the word or the topic is about people** (two people talking, a job, a feeling shown on a face). Otherwise show objects, places, animals, nature, symbols or scenes without people.
- The 9 English templates' deck pictures are made again with this rule where they now show people without need. The PR says how many and what it cost.
- New word pictures follow the rule. Word pictures already made are not made again in this round. **(lead)**

## Streams of round 3
One stream = one session = one worktree = one PR into `v2`. Quick check per PR as in `docs/v2/README.md`. No Maestro pass per PR: the full tests run on the joined build. Merge your own PR when its GitHub checks are green; never `--auto`, never red. The app builds that are out (TestFlight builds 2 and 3, the Android APK, V1) talk to the same live server: every server change keeps them working.

| Stream | Builds | Owns |
|---|---|---|
| **R5. Word level (server)** | Part A on the server, the eval script, the new step text in "Making your plan" | `apps/server/src/plan/` (not the picture files), `apps/server/src/templates/` (not pictures), `apps/server/templates/*.json`, `apps/server/scripts/` (new eval script), the making steps in `apps/mobile/src/onboarding/` |
| **R6. Rounds (server)** | Parts C and G on the server | `apps/server/src/review/`, its tests and migrations |
| **R7. Review screens (app)** | Parts B, D, E, F, H and G in the app | `apps/mobile/src/review/`, `apps/mobile/src/app/review/`, `apps/mobile/src/app/(tabs)/review.tsx` |
| **R8. Pictures (server)** | Part I | `apps/server/src/plan/pictures.ts`, `deck-picture.ts`, `own-pictures.ts`, `apps/server/templates/pictures/`, the picture scripts |

Shared files as in round 2: `apps/server/src/db/schema.ts` and `drizzle/`, `apps/server/src/app.ts`, `apps/mobile/src/api/client.ts`, the i18n files (add your keys; `npm run i18n:translate`), `openapi.json` and `schema.ts` (made again, never merged by hand).

Tests of a rule that changed here ("BACK IN N DAYS", the counter of words only, `numberOfLines={2}` on options) are replaced by tests of the new rule and listed under `Tests replaced:` in the PR.
