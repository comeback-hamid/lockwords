# V2 contract between the app and the server

App streams build against these shapes with sample data. Server streams build the real routes. **The server's OpenAPI document is the final truth.** A server stream that must change a shape here changes this file in the same PR and tells the lead session, so the app streams hear it.

Field names are the JSON names. `?` means the field can be missing or null.

## 1. Profile (stream E writes it, B1 reads it)
`PUT /v1/profile` keeps its V1 fields, with these changes:

| Field | Change |
|---|---|
| `interests` | Not asked any more. The server accepts an empty list. |
| `goal` | New value `exam`. |
| `exam?` | `ielts` · `toefl` · `gre` · `cambridge` · `other`. Only with `goal = exam`. |
| `wordsPerDay` | `5` · `10` · `15`. Default `10`. |
| `chatLanguage` | Not asked any more. Kai chats in the learned language with the translation switch. |
| `appLanguage?` | `native` or `target`. Null = follow the level: `native` for brand new and beginner (A0, A1), `target` for the rest. |

Answers from the onboarding chat (all free text, all optional), saved by `PUT /v1/profile/chat`:
`name`, `occupation` (job or field of study), `goal?` (round 2: the answer to Kai's goal question, what they want to reach in the next 3 to 6 months; kept apart from the profile's own `goal`, the one picked before the chat), `targetDate?` (ISO date, `2027-01-20`), `targetNote?` (what the date is for), `firstWords?` (what they want to learn first). A body without `goal` (an app build before round 2) works as before.
- Only the fields that are sent are saved; a field left out keeps its value. Free text is at most 300 characters. The V1 field `chatLanguage` is still taken.
- `PUT /v1/profile` answers with the profile and its V2 fields: `exam` (null unless `goal = exam`), `wordsPerDay` (10 when not sent), `appLanguage` (null when not sent). Saving the profile again keeps the chat answers.
- **Built by B1** (the fields, the two routes). Stream E only sends them.

## 2. Templates (stream A makes them, B1 reads them)
One JSON file per journey in `apps/server/templates/`. A template is a **skeleton**: names and word lists only. No meanings, no word pictures, no quick checks. The deck pictures are files next to the templates: `apps/server/templates/pictures/<title as a file name>.webp` and `index.json` (key, title, topic tags), made by `apps/server/scripts/deck-pictures-make.ts`.

```json
{
  "id": "en-b1-b2-work",
  "learning": "English",
  "from": "b1", "to": "b2",
  "focus": "general | work | ielts",
  "decks": [
    {
      "title": "Talking in meetings",
      "situation": "one line: when the learner needs these words",
      "items": [
        { "text": "follow up", "kind": "word | phrase | phrasal_verb | collocation | idiom", "band": "easy | at_level | stretch" }
      ],
      "spares": [ { "text": "circle back", "kind": "phrasal_verb" } ]
    }
  ],
  "judged": { "by": ["claude-…", "gpt-…"], "score": 0, "rounds": 1, "passed": true, "notes": "short" }
}
```
- About 40 decks (36 to 44), about 1,000 items in total. A deck has 20 to 30 items (10 to 15 for A0 to A1). The total does not need to be exactly 1,000. **`en-a0-a1` has small decks, so it holds about 500 items, not 1,000.** Live A0 and A1 plans are about 470 items; Hamid kept that size on 2026-12-08 (the band shows the real number).
- Every deck has **5 spares**: harder items for the same situation. They replace "Too easy" words. A spare has no `band`.
- No item is twice in a template, as an item or as a spare. An item is at most 8 words and 60 characters.
- `judged`: `score` is the mean of the two judges' scores (0 to 100) at the last judging, `rounds` is how many judge-and-fix rounds ran (1 to 3), `passed` says whether it passed (no "must" fix left and a score of 85 or more). The strict shape and the code checks are in `apps/server/src/templates/` (`shape.ts`, `checks.ts`). `apps/server/templates/judging/` and `work/` are not templates.
- The word rules are in `docs/vocab-engine.md`. The focus is **practical language**: phrases, phrasal verbs, collocations and useful expressions, not rare words. A0 gets no idioms.

The first 9 templates: `en-a0-a1`, `en-a1-a2`, `en-a2-b1`, `en-b1-b2`, `en-b2-c1`, `en-c1-c2` (focus general), `en-b1-b2-work`, `en-b2-c1-work`, `en-b1-b2-ielts`.

## 3. The plan
### Make it (end of the onboarding chat)
`POST /v1/plan` (no body; `?with=level` as for the status) → `202 PlanStatus`. The server makes the plan's skeleton for this learner with the model (every language, English too, Hamid, 2026-12-08, after the blind test in `docs/v2/template-vs-live-2026-12-08.md`; it used to pick a template and tailor it), checks the level, and prepares the first deck. `templateId` is then `null`. Send it **after** `PUT /v1/profile/chat`.
- `409 { "error": "no_profile" }` when the profile is not saved yet.
- Asking again while a plan is being made or is ready makes nothing new and answers with the same status. After `failed`, asking again tries again (the saved decks are kept).

`GET /v1/plan/status` (round 3: `?with=level`) → `PlanStatus`
```json
{ "state": "making | ready | failed",
  "steps": [ { "key": "pick | tailor | check | level | first_deck | pictures", "done": true } ] }
```
The app shows the steps in the "Making your plan" box and polls every second.
- `steps` always has the five keys, in this order, and `level` after `check` when the app asks `?with=level` (round 3: the level check of the plan's decks; app builds before round 3 do not know the key and never get it). `404 { "error": "no_plan" }` before the first `POST /v1/plan`.
- `ready` comes when the first deck has its words and pictures (about a minute with the real models). The next two decks are prepared after that, in the background: read their `state` from `GET /v1/plan`.

### Read it
`GET /v1/plan` → `Plan` (`404 { "error": "no_plan" }` before the first `POST /v1/plan`; while the plan is being made `decks` can be empty)
```json
{
  "goalWords": 550,
  "learnedWords": 360,
  "sentence": "Ready for your interview on 20 January.",
  "sentenceIn": { "learning": "Ready for your interview on 20 January.", "own?": "Listo para tu entrevista el 20 de enero." },
  "deckCount": 40,
  "wordsPerDay": 10,
  "decks": [ PlanDeck ]
}
```
`PlanDeck`
```json
{
  "id": "uuid",
  "position": 0,
  "title": "Your job interview",
  "titleTranslation": "Tu entrevista de trabajo",  // null when there is none
  "kind": "plan | own | random",
  "wordCount": 20,
  "state": "skeleton | preparing | ready",
  "pictureUrl": "https://<server>/pictures/deck/<name>.webp",  // a full address; always there (round 2), see below
  "stages": [3, 3, 2, 1, 0],
  "growth?": [3, 3, 2, 0, -1],   // item 107
  "planted?": 4,                 // item 107
  "started": true
}
```
- **`sentence` is in the app language of the learner** (`docs/product.md` 7.6): their own language when the app is in it (`appLanguage = native`, or null with level Brand new or Beginner), the learned language otherwise. The server keeps both and picks; the app just shows it. Until the own-language one exists (a few seconds for an old plan), the learned-language one is sent.
- **Round 2: how the sentence is written.** From the learner's goal answer (`goal` of `PUT /v1/profile/chat`), the goal picked before the chat, the level and the date. Never from `firstWords` or the job: its writer (`apps/server/src/plan/sentence.ts`, one short call at the same time as the tailoring) is not given them. No `targetDate` = no date and no number in the sentence. No goal answer (an older app build) = built from the picked goal, the level and the date. A writer that fails twice gives the built-in sentence ("You can reach B1.", "Ready for your IELTS on 14 March.").
- **`sentenceIn`** (round 2) has the sentence in both languages (`own` is left out until it exists). The onboarding plan box uses it, because there the chat's translation switch picks the language. Every other screen shows `sentence`.
- **`titleTranslation` is the deck's name in the learner's own language. Every `plan` and `own` deck has one**; `random` decks have null. It is null only for a short time: an old plan, or a deck that came without one, gets it in the background after the next `GET /v1/plan` (one try a minute at most), and when the two languages are the same it stays null. **The app shows `titleTranslation` while the app is in the learner's own language and `title` otherwise** (one helper, `shownTitle()` in `apps/mobile/src/i18n/app-language.ts`), and `title` whenever `titleTranslation` is null.
- **`pictureUrl` is always there, for every deck of every kind, from the first read** (round 2, `docs/v2/round-2.md` part 2). It is one of two addresses, both loaded with no login: `/pictures/deck/<name>.webp` (a picture of the library that ships with the server: the template picture of a deck with a template title, or the closest one for any other deck) or `/pictures/<uuid>` (the deck's own drawn picture; for a `random` deck its first word's picture). **The address of a deck can change once**, from the closest picture to its own, a few seconds to a minute after the deck was made: the app just shows what the last read says. A library picture may be kept by the phone for a day, a `/pictures/<uuid>` one for ever. In `openapi.json` the field stays optional (the shape did not change, so the builds that are out keep working); only a server set up with no picture library leaves it out.
- `stages` has one number per word (0 to 5). `wordCount` and `stages` leave out "Too easy" words. **(Item 107, 2026-12-09)** In `stages` a 0 is a seed **or** a word not met yet (old apps draw both the same). **`growth?`** tells them apart: one number per word, in the same order, `-1` = not met yet, `0` to `5` = the planted word's stage. **`planted?`** = how many of the deck's words are planted (for "N planted · M to go": M = `wordCount` − `planted`). `Plan` also has **`plantedWords?`** (all planted words of the plan; the same number as `learnedWords`). All three are optional for the app.
- `position` is the place in this list, from 0, single-word decks included. `deckCount` is the length of the list. `goalWords` is the number on the band ("Your next 550 words"): the words of every deck in the list (the sum of `wordCount`: no spares, no "Too easy" words), **to the nearest 50**. It follows the plan when decks are added or removed. It is never under `learnedWords`, a plan under 25 words sends its real count, and while the plan is being made (no decks yet) it is 1000. The app puts this number in the band's title and count.
- `started` is true once one word of the deck was swiped.
- `state = ready` means every card has its meaning, picture and quick checks. Only the deck in use and the **next two decks** after it are kept ready. The rest are `skeleton`. `preparing` = a job is making the cards now (about a minute). A deck whose picture or quick-check call failed is still `ready`: some cards then have no picture or no check.
- **The deck in use** is the first deck in the plan's order that still has a word not met yet (not planted, not Too easy).
- `learnedWords` counts every planted word (swiped Got it or Hard at least once). "Too easy" words do not count.
- `kind = random` decks ("Random words · December", then "Random words · December 2") come first in the list, oldest first. An `own` deck goes right after the deck in use (it gets its place the first time the plan is read after it was made).

### Change it
- `PUT /v1/plan/order` `{ "deckIds": ["…"] }` → `Plan`. Only decks that are not started can move. `deckIds` names **every `plan` and `own` deck once**, in the new order, and **no `random` deck** (they always come first). Anything else → `400 { "error": "bad_request" }`. A started deck that would change its place → `409 { "error": "deck_started" }`.
- `DELETE /v1/plan/decks/{id}` → `Plan`. `404 { "error": "not_found" }` for an unknown deck. Any deck of the list can be removed.
- After both, the server prepares what is now among the next two decks.
- Kai's plan changes (stream H) use the chat routes: see section 10. They only touch decks that are not started.

## 4. A deck page
`GET /v1/decks/{id}` → V1 `Deck` plus `state` and, per word, `cardReady: boolean`.
- The deck's `titleTranslation` (already in the V1 `Deck`) is its name in the learner's own language; the app shows it as the page title while the app is in that language (section 3).
- `state = ready`: tapping a word opens its card. `GET /v1/cards/{id}` → the card back: `id`, `word`, `translation`, `meaning?`, `example`, `exampleTranslation`, `pictureUrl?`, `voiceUrl?`, `stage`, `planted?` (item 107: false = not met yet). `pictureUrl` is a full address (in the V1 `Deck` the same picture is `imageUrl` on each card).
- `state = skeleton` or `preparing`: words only (`word`; `translation` and `example` are empty strings). No card opens: `GET /v1/cards/{id}` → `409 { "error": "card_not_ready" }`.
- A single-word deck's `title` is its month name here too ("Random words · December"). In Kai's chat the month name is `addToLabel` and `deckLabel` (section 10).
- The V1 route `GET /v1/plan` (three deck ideas) moved to `GET /v1/word-plan`. The app never called it.
- `DELETE /v1/cards/{id}` works in both states.
- The app's word card (D3b) is drawn from the card in `GET /v1/decks/{id}` (it has every field of the card back), so it opens with no wait.

## 5. Review
**Built by B2** (`apps/server/src/review/`). The lines marked **(B2)** are details the first text left open or changed.

`GET /v1/review/home` → `{ "newCount": 10, "dueCount": 4, "canContinue": true, "fromDeckTitle?": "Your job interview", "fromDeckTitleTranslation?": "Tu entrevista de trabajo", "widgetCardOpen": true }`
- **(R1, round 2)** After the first round of the day is done, `newCount` and `dueCount` are 0 (also in the middle of a next round) and `canContinue` says whether "Continue" has something. Review home then shows "Continue" in place of "Start". Before that, `canContinue` says whether Continue will have something when today's round is done.
- `newCount` and `dueCount` are what is **left** in today's round. `fromDeckTitle` is the deck of today's first new word; it is left out when no new word waits. `fromDeckTitleTranslation` is that deck's name in the learner's own language, left out when the deck has none; the app picks between the two like for every deck name (section 3).
- **(B2, changed 2026-12-05 by `widget-added-check`)** `widgetCardOpen` is false once the app said a widget is on the phone (`POST /v1/widget/added`), after two closes, or within 2 days of the first close. One close hides the card for 2 days, then it comes back once. A row closed before this change counts as one close.

`GET /v1/review` → `Round`
```json
{ "items": [ RoundItem ], "canLearnMore": false, "canContinue": true, "newWordsDone": false, "wordsMaking": false, "cards": [ ReviewCard ] }
```
- **(R9, round 4) `newWordsDone`:** today's new words are used up once this round is done. The daily cap is **20 new words, or 2 × the learner's words a day if that is more** (today's own round counts). The next rounds of `POST /v1/review/next` are then **practice only**, Hard words first. The app shows "That's all the new words for today. Now we practice." on the round card of the first round where it is true (and `canContinue` is true). Every `Round` has it (`GET /v1/review`, `POST /v1/review/next`, `POST /v1/review/more`).
- **(R9, round 4) `wordsMaking`:** no new word is ready now because the plan's next deck is still being made, and the cap is not reached. With `canContinue: false` the app shows "Your next words are being made. Come back soon." With `canContinue: false` and `wordsMaking: false` it shows "All done for today. See you tomorrow."
`RoundItem` is one of:
```json
{ "kind": "card", "card": ReviewCard }
{ "kind": "check", "check": QuickCheck, "card": ReviewCard }
{ "kind": "check", "check": QuickCheck, "card": ReviewCard, "practice": true }
{ "kind": "card", "card": ReviewCard, "practice": true }
```
- **(R11, round 5)** `{ "kind": "card", "practice": true }` is a **word card shown again** in a next round (part D of `docs/v2/round-5.md`): a word swiped in the round before comes back as its card. It is practice: see "Swiped words come back" under `POST /v1/review/next`. An app build that does not know the field shows it as a normal card; its swipe is still taken as practice.
- **(R1, round 2)** `practice: true` is a check of a next round (see `POST /v1/review/next`). It is left out on every other item.
- **(R6, round 3)** `practice: true` is also a practice check that **waits in the open round**: the check of a word swiped Got it in this round (see `practiceLater` on the swipe), and the practice that fills a short round. They follow the practice rules of `POST /v1/review/next` (right = no change, wrong = Hard, skip = gone, two check types per word a day). A practice item's identity is its `check.id`: an app that keeps its round (round 3, part B) matches items by it.
- **(R6, round 3) Never a round of 1 or 2.** When today's own round starts (the first `GET /v1/review` of the day that has an item) with fewer than **10** items, the server adds practice checks of words the learner has seen before and that are not due today, **Hard words first** (hard now, or last swiped Hard or answered wrong), then the lowest stage, then the word seen longest ago, up to 10 items. They come **at the end** of the round. The round is filled **once**: it does not grow again as it gets shorter. A round with no item of its own is not filled; a round with nothing to practice stays short. `?deckId=` rounds are never filled.
- **(R6, round 3)** Every practice check that waits in today's own round and is not done yet is listed at the end of `items` each time the round is read: first the ones of words swiped Got it today, in the order they came, then the fill. Once a next round is open, they are listed by `POST /v1/review/next` instead (`GET /v1/review` then stays as it was).
- **(Build 12, 2026-12-09) Practice is mixed in.** Every list of `items` the server sends (`GET /v1/review`, `POST /v1/review/next`, `canContinue` rounds) is put in the mixed order last: the practice checks are spread over the places between the word cards, so no two checks are next to each other while a word card can go between them. The word cards keep their order. A check whose word card is in the same round stays at least 3 items behind that card. Checks of different types change places so that no type comes twice in a row when the round has another type. This replaces "listed at the end" above and "first" in the next-round order below; which items are in a round did not change. The type of a new practice check avoids the type of the check before it (and, for `practiceLater`, the type that waits most in the round) when the word's level and stage allow another type. The app places a `practiceLater` item by the same rule: at least 3 items later, then the first place with no practice next to it.
- **(Build 12, 2026-12-09) `feedback.tip`**, on the answer of a Make a sentence check: `feedback` is `{ good, verdict, fix, tip? }`. `tip` is one short line for a real grammar problem, with the words to show bold between two stars (`Use **were**, not **was**.`), else null. A fine sentence or a tiny slip has `fix: null` and `tip: null`. Older apps do not read `tip` and keep showing `fix`.
- **(Build 18, 2026-12-09, items 110 and 111) The two parts of `feedback`.** The shape did not change: `{ "good": boolean, "verdict": string, "fix": string | null, "tip"?: string | null }`. What the texts are did:
  - `verdict` is **the feedback line**, always there, at most 60 characters, one emoji at the end. It is short praise ("Great! 👍", "Amazing! 🎉", "Well done! 👏"; Kai varies it), also when there is a tip. Only for a poor sentence (`good: false`, or one very hard to follow) it is one kind line that starts with "Next time, " ("Next time, use the word in your sentence 🙂"). It never names a grammar mistake, and it reads well alone.
  - `tip` is **the tip**, for its own small box: null most of the time, else ONE short line (at most 10 words, 120 characters) with the right and the wrong words between two stars. `fix` comes only with a tip.
  - **Language:** from B1 (`levelCode` b1 and up) `verdict`, `tip` and the answers of `POST /v1/cards/{id}/use-it` and `/ask` are in the learned language, whatever `chatLanguage` is (`practiceOf`, `src/plan/learner.ts`). Below B1 `chatLanguage` decides, as before. Make a sentence is only given from B1, so its feedback is always in the learned language.
- **(B2)** A check item also carries its word's `card`: after a skip the app shows that card as a normal card (the server gives it as a card too the next time the round is read).
- **(B2)** `cards` is the V1 field (the card of every item, each once). It stays until stream D is merged, then it goes. **(R6, round 3)** In `GET /v1/review` it leaves out the cards of practice items (the V1 app would show them as cards it cannot swipe).
- `canLearnMore`: a prepared new word waits beyond today's number. It stays for the app builds that are out (TestFlight build 2, V1), which show "Learn 5 more words".
- **(R1, round 2)** `canContinue`: when this round is done, "Continue" has something (practice or a new word). The app shows **Continue** on "All cards done" when it is true, and "New words are being prepared" with no button when it is false.
- A `ReviewCard` carries `deckTitleTranslation?`: its deck's name in the learner's own language, left out when the deck has none. The app shows it on the card's deck chip while the app is in the learner's own language (2026-12-03).
- `?deckId=` and `?first=` work as in V1. The card asked for with `first` always comes as a card, never as a check.

`QuickCheck`
```json
{
  "id": "uuid", "cardId": "uuid",
  "type": "gap | meaning",
  "prompt": "I will ______ with the client after the meeting.",
  "word?": "deadline",
  "options": ["follow up", "give up"],
  "answer": 0,
  "optionsIn": "native | target"
}
```
- `gap`: **3 options** (2026-12-14; 2 when the writer gave one good wrong option, and for checks saved before), no picture, the word is not shown (`word` is left out; `prompt` is the sentence). **Only for a learner at A0 or A1** a gap check also has `translation` (the sentence in the learner's own language, with `______` in place of the words that say the item) and `translationAnswer` (those words, to fill the gap after the answer). Both are left out for everyone else and for a check saved before.
- **Every card** (`ReviewCard`, `Card` of a deck, `CardBack`) may have `info`: `{ pos, register?, note?, level? }`, codes for the word info line ("noun · everyday · B1"; `apps/server/src/llm/word-info.ts` has the sets). At most 3 parts: `note` comes in place of `register`. Left out when the card has none: the app shows no line. The app skips a code it has no text for. `meaning`: 3 options, `prompt` and `word` are the word; options in the learner's language up to B1, in the learned language from B2. **(Build 18, item 112)** Every option of `meaning` is **5 words at most** (60 characters; 16 for a script with no spaces). The right option is the card's translation or meaning when it fits, else a short form of it made with the checks; a check with no short right option, or fewer than 2 short wrong ones, is not made. Checks saved before build 18 keep their options until `scripts/short-options-backfill.ts` is run.
- A round holds the words due today (oldest due first), then today's new words.
- **New words per day:** the learner's `wordsPerDay` plus what "5 more" added today, less the new words already started today. They are taken in plan order: single-word decks first, then the plan's decks. When a deck has no new word left, the next deck goes on by itself. **(B2)** A plan deck that is still being prepared stops the list there for that minute. A new word beyond today's number cannot be swiped (`409 not_due`).
- **Quick checks:** at most 1 in every 3 items (a check needs 2 other items before it; **(R1, round 2)** it was 5), in place of its card, only for a due word whose last review was a Got it swipe, never twice a day for one word. **(B2)** Type by level and stage (`docs/product.md` 7.2); **since 2026-12-09 (item 107 follow-up) every type starts one stage earlier and a seed (stage 0) gets pick the meaning**; a word that has only one of the two gets that one.
- **The first round** (the learner never reviewed before): exactly 2 checks, as **extra** items: a `meaning` check right after the 3rd card about the 2nd word, and a `gap` check after the 7th card (or the last one, with 5 words a day) about the word before it. **(B2)** An answer to these two never changes a level: their word was swiped a moment ago, and a word moves once a day.

`POST /v1/cards/{id}/swipe` `{ "direction": "hard | got_it | too_easy" }` → `SwipeResult` (`id`, `stage`, `known`, `hard`, `backInDays`, `again`, `replacement?`)
- **(Item 107, 2026-12-09; it was "a brand-new card goes to stage 2" and "hard: stage 1")** The rule is `docs/product.md` 7.5. A word not met yet: `got_it` or `hard` plants it as a seed (`stage` 0, `planted` true, back in 1 day). A planted word: `got_it` = up one stage, then it waits 1, 3, 7, 30, 30, 90 days by its new stage (0 to 5). `hard` = the same stage, back tomorrow, on the lock screen; the second miss in a row on another day = down one stage (never below 0). A word stops being `hard` at the second Got it in a row.
- **New optional fields (item 107):** `SwipeResult.planted?` (boolean, the word after the swipe). **`ReviewCard.planted?`** (boolean) on every card the review routes send: round cards and items, `practiceLater.card`, the card of `POST /v1/review/undo`. `false` = not met yet (a new word); `true` with `stage` 0 = a seed. An app tells a new word by `planted === false`, and when the field is missing (an older server) by `stage === 0`. The deck page's cards (`GET /v1/decks/{id}`) and `POST /v1/cards/{id}/restore` have `planted?` too.
- `too_easy`: the word leaves the deck (`known: true`). It is not learned, not counted, and can be restored (`POST /v1/cards/{id}/restore`). It does not use up one of today's new words.
- **(Item 107)** The spare word is a **harder** one: for English the first spare of the deck that is rarer than the word taken out (frequency rank), or the rarest spare left when none is; other languages take the next spare. `replacement` also has `planted?: false`.
- **(B2)** `replacement?` is `{ "id", "deckId", "word" }`, **not a full `ReviewCard`**: the spare word's card (meaning, example, picture, quick checks, sound) is made in the background, in a few seconds. It is a new card at the end of its deck and comes into a later round when its turn comes. Left out when the deck has no spare left (or is not a plan deck).
- V1 names `easy` and `known` are accepted until the app streams are merged. They are saved as `got_it` and `too_easy`.
- **(R6, round 3) `practiceLater?`**, on `got_it` (and `easy`) only: a `RoundItem` `{ "kind": "check", "check": QuickCheck, "card": ReviewCard, "practice": true }`, one practice check of the word just swiped. The app puts it into the open round **after at least 3 other items** (at the end when fewer are left). The check type is the one the word did not have today (the type of its stage first). Left out when the word has no check type left today, and in the learner's very first round (it keeps its exactly 2 checks). The server keeps it: an app build that does not know the field gets it at the end of the round the next time the round is read. Undo of the Got it swipe takes it back too: the app then removes it from its round (by `check.id`). Too easy and Hard give none.

`POST /v1/checks/{id}/answer` `{ "choice": 0 }` or `{ "choice": null }` (null = skipped) → `{ "correct?": true, "stage": 3 }`
- Right: the word goes up one stage. Wrong: the same as Hard. Skipped: nothing changes, there is no `correct`, and the word comes back as a normal card.
- `stage` is the word's stage after the answer. A choice that is not an option → `400`. An unknown check → `404`.
- **(B2)** A word that is not due, or was already swiped today, keeps its stage whatever the answer (`correct` is still sent).

`POST /v1/review/more` `{ "count": 5 }` → `Round` with 5 more new words. Only 5 is taken. When no prepared new word waits, the round comes back unchanged. It stays for the app builds that are out; the round-2 app calls `next`.

`POST /v1/review/next` (no body) → `Round` **(R1, round 2)**: the next round, "Continue".
- It holds **practice of the round before** (one check per word that was swiped Got it or Hard, or answered; Hard and wrong words first; **(R6, round 3)** a check that still waited in the round before comes here) mixed with **5 new words** in plan order (a spare word that took the place of a Too easy word is the last word of its deck, since 2026-12-14; it came first before): 2 practice checks, a new word, and so on; what is left of either comes last. `canLearnMore` is false.
- **(R6, round 3)** With fewer than **10** items, the round is filled up with practice of words seen before (as for `GET /v1/review`: Hard first), mixed in like the other practice. A round with nothing at all is not filled: `{ "items": [], "canContinue": false }` stays as it was.
- **(Item 128, 2026-12-09) Every round has at least 10 items** (`MIN_ITEMS` in `apps/server/src/review/round.ts`; the app's `ROUND_MIN`). No new field: only more items of the shapes the app already knows.
  - A new next round that is still under 10 after that practice gets what is missing like an extra round (below): early reviews (`card` items with `"practice": true`) and new words (they may pass the daily cap) in turns, about half each. Never a word that is already in the round. A learner with fewer than 10 things gets what there is.
  - The practice checks that still wait in today's own round when it ends are part of that next round (they were a round of their own).
  - **Late new words.** When today's own round was started, no word is due, and fewer than 10 items are left in it that are new words (a spare word, a word from Kai, a deck made meanwhile), `next` does **not** answer with today's round: it starts the next round, and those words are its first new words (a round that is full of words that come back has them in the round after). From then on `GET /v1/review` has no new words, as after every first `next`. A day that was not started is never treated this way: its own round keeps the day's number of new words.
  - A word card shown again that already has its mark of an earlier round today (a Hard word that comes back once more) loses the mark when the round is kept, so asking again gives the same round and its swipe is practice.
- Asking again before the round is finished gives the same round back: the items that are still to do, in the same order. No new words are added on top. **(R6, round 3)** The practice checks of words swiped Got it in it come at the end, and the round is not finished until they are done.
- Before today's own round is done it answers with today's round as it is (the same as `GET /v1/review`). (Item 128: but for late new words, above.)
- Each next round adds its new words to today's number, so they can be swiped. A new word outside the round is still refused (`409 not_due`).
- **Practice per word and day:** each check type once; the type the word did not have today comes first (a type it had in the first round counts). A word that had both is not practiced again that day. A word whose practice was skipped is not practiced again that day. A word with no quick check is never practiced.
- No new word is ready: practice only.
- **(Item 107 follow-up, 2026-12-09) An extra round: never empty.** When nothing is left for a next round (it was `{ "items": [], "canContinue": false }`), the server sends 10 word cards: new words of the next decks (normal `card` items; they may pass the daily cap) and **early reviews**, in turns, about half each. **An early review is a `card` item with `"practice": true`**, the same shape as a word card shown again (round 5): the app needs no change. Its swipe: `got_it` or `too_easy` → `200`, nothing changes (`backInDays` null, no history row); `hard` → a Hard (the same stage, back tomorrow). Undo takes it back. Early reviews are planted words that are not due, the nearest day first; never a word met today, unless nothing else is left. `canContinue` (here and in `GET /v1/review/home`) is therefore **true whenever the learner has one planted word or one new word ready**; `{ "items": [] }` comes only for a learner with neither. `GET /v1/review/summary`: an early review that was remembered counts in `today.watered` (only there).
- **(R9, round 4) The daily cap.** A next round takes at most what is left of the cap (`20`, or `2 × wordsPerDay` if more, less the new words started today). Once the cap is reached, a next round is **practice only**: practice of the round before and of words seen before, Hard words first, up to 10 items. Here a round is also filled when the round before left nothing to practice, so the rounds go on while a seen word can still be practiced (each word at most its two check types a day). Nothing left to practice: `{ "items": [], "canContinue": false, "newWordsDone": true }`.
- `POST /v1/checks/{id}/answer` for a practice check: right → `{ "correct": true, "stage": <unchanged> }`, nothing is saved in the history. Wrong → the same as Hard, `{ "correct": false, "stage": <the word's stage after a Hard> }` (item 107: a first miss keeps the stage). `null` (skip) → `{ "stage": <unchanged> }`, and the word does **not** come back as a card. A second answer to the same practice check changes nothing.
- Undo works on a practice answer as on every check answer: `check` is that same check, and it is back in its place in the round. **(R6, round 3)** A check that waited in the round waits again (at the end).
- After a next round was started, `GET /v1/review` has no new words of its own any more that day (`items` is empty unless a word is due): the new words come through `next`.

**(R11, round 5) Swiped words come back** (`docs/v2/round-5.md` part D). This replaces "practice of the round before" and the mix of 2 practice checks and a new word, above.
- **Which words come back:** every word of the round before that was swiped **Got it** or **Hard** (or answered in a quick check: right counts as Got it, wrong as Hard) comes back **once** in the next round. Too easy words never come back. For the first next round of the day, "the round before" is today's own round: every word swiped or answered in it (a practice check of its fill counts only when it was answered wrong). For a later one, it is the new words of the round before that were swiped Got it or Hard, and its practice items that ended Hard (a word card swiped Hard, a check answered wrong).
- **How it comes back:**
  - **Hard** (the word's last swipe or answer today was Hard or wrong): its **word card** (`{ "kind": "card", "practice": true }`), and also a **practice check** when the word has a check type left today. The check comes at least 3 items after the card (at the end when the round is shorter).
  - **Got it** (or a right answer): a **practice check**, the type it did not have today (the type of its stage first). With no check type left today (or no checks at all), its **word card** comes instead.
  - A word that had its practice check in the round before (round 3, part G) still comes back.
- **The order and the size:** the words that come back go **first, Hard first** (each in the order it came). Then the new words (up to 5, in plan order, within the daily cap; a spare word is at the end of its deck since 2026-12-14). Then the second item of each Hard word (its check). Then the fill of round 3 (practice of words seen before, Hard first) up to **10**. The round holds **at most 15 items**: what does not fit is left out from the end (the fill first, then the Hard words' checks, then new words). The first item of each word that comes back is never left out, so a round can have more than 15 items only when more than 15 words come back. When nothing comes back and no new word is ready (or the cap is reached), the round is practice of today's words and words seen before (Hard first) while one has a check type left; with nothing to practice: `{ "items": [], "canContinue": false }`.
- **A word card shown again** is practice: it never moves the word up.
  - Swiped **Hard**: the same as a Hard swipe (item 107: the same stage, back tomorrow, on the lock screen, widget looks start at 0). The word comes back once more in the round after.
  - Swiped **Got it** or **Too easy**: nothing changes (the word was judged today already).
  - The answer is a normal `SwipeResult` (`200`, never `409 not_due`), with the word's state after the swipe, `backInDays` null when nothing changed, no `replacement` and no `practiceLater`.
  - Undo takes it back: the card is back in its place in the round (`POST /v1/review/undo` answers with the card, no `check`). After a Hard, the word's stage goes back too.
- A swipe on a word card that is not a practice item of the open round is judged as before (`409 not_due` for a word already swiped today).
- `practice: true` checks keep their rules (right = no change, wrong = Hard, skip = gone).
- `GET /v1/review/summary` counts a Hard on a word card shown again as Hard (the word's last swipe today).

`POST /v1/review/undo` → `{ "card": ReviewCard, "check?": QuickCheck }`. **(Item 107)** The word gets its whole state back: stage, planted or not, its misses and the hard mark. As in V1, and it also takes back a quick-check answer: then `check` is that check, to show again. Undoing a Too easy swipe also takes its spare word out of the deck again. A skipped check is not an action: undo then takes back the swipe before it.

`GET /v1/review/summary` → `today` has `words`, `minutes`, `gotIt`, `hard`, `tooEasy`, `stages`. A right answer and a good sentence count as Got it, a wrong answer as Hard. **(B2)** `easy` and `known` (the V1 names, same numbers) stay until stream D is merged. **(Build 12, 2026-12-09)** `today` also has `planted` (new words met today; a new word that was Too easy is not planted) and `watered` (older words reviewed today). A word is one or the other, by its first swipe or answer of the day. The app reads them as optional. **(Item 107)** `planted` = words planted today (not met before today), `watered` = planted words reviewed today, and **`grew?`** = words that are at a higher stage now than before today's first swipe (a new seed has not grown).

`GET /v1/review/rules` → `{ "gotItBackInDays": [1, 7, 30, 30, 90, 90], "plantedGotItBackInDays?": [3, 7, 30, 30, 90, 90] }`, for the stamp "GOT IT · BACK IN 3 DAYS". **(Item 107)** `gotItBackInDays[0]` is for a word not met yet (planted, back in 1 day); places 1 to 5 are for a planted word at that stage. `plantedGotItBackInDays` is for a planted word at stage 0 to 5, so place 0 is a due seed (3 days). An app uses `plantedGotItBackInDays[stage]` when the card has `planted: true`, else `gotItBackInDays[stage]`. `easyBackInDays` is the V1 name.

`POST /v1/widget-card/close` → 204. The widget setup card on Review home closes: for 2 days the first time, for good the second time.

`POST /v1/widget/added` `{ "kinds": ["lock", "home"] }` → 204. The app saw a widget on the phone (one or both kinds). The first time is saved; the card then stays closed. An empty list or another kind → 400 `bad_request`.

### 5b. The daily notification "Do you remember this word?" (build 18, feedback item 121)
`GET /v1/notifications/words` (header `X-Time-Zone`, as the review routes) →
```json
{ "language": "native", "words": [ { "day": "2026-12-09", "cardId": "…", "word": "reliable", "translation": "قابل اعتماد", "kind": "hard" }, { "day": "2026-12-10", "cardId": "…", "word": "deadline", "translation": "مهلت", "kind": "next" } ] }
```
- The server sends no notification (Expo push and Firebase are blocked for many learners). It only picks the words. **The phone schedules them itself**, one a day at most, and asks again whenever the app opens. The hour, the permission and "skip today after a round" are the app's rules (`docs/product.md` 7.4).
- `words`: one for today and one for each of the next 6 days on the learner's clock, in order. `day` is the calendar date there. Fewer than 7 when the learner has fewer words; empty when they have none. No word twice.
- `kind: "hard"` = a word swiped Hard (the same words as the widget plan), newest miss first. `kind: "next"` = a word not met yet, with its meaning, of the deck in use or the deck after it; the hardest band first (stretch, at level, easy), then plan order. A skeleton card (no translation yet) is never sent.
- **Which word on which day** follows the day's number, not the moment of the call, so a day keeps its word when the app asks again: hard words have the even days, next words the odd ones, and each kind walks through its list. With only one kind, it has every day.
- `language`: the language of the notification's own text. `native` for Brand new and Beginner, `target` for everyone else; the profile's `appLanguage` wins (the app-language rule, `docs/product.md` 7.6). No profile yet: `native`.
- Nothing is saved, and no card changes. `401` without a login.
- **(b20-practice-minutes, 2026-12-12)** Each word may have **`more?`**: up to 2 more words `[{ "cardId": "…", "word": "…" }]` for a reminder that names a few ("Do you know these words?"). Same lists, same order, picked after the 7 days' own words; no word is used twice in the 7 days. Older apps read the day's word as before.

### 5c. Practice minutes (b20-practice-minutes, 2026-12-12)
The learner promises a daily **minimum** of 2, 3 or 4 minutes (`dailyMinutes`, section 6). The phone counts active practice seconds and sends the day's total.
`POST /v1/review/practice-time` `{ "seconds": 185 }` (header `X-Time-Zone`) →
```json
{ "day": "2026-12-12", "seconds": 185, "goalSeconds": 240, "goalReached": false, "streakDays": 5 }
```
- `seconds`: a whole number from 0 to 86400, else `400 { "error": "bad_request" }`. Kept per review day (starts at 04:00). The larger number is kept, so a late older send changes nothing.
- A rise larger than the real time since the last send (or, for the first send of the day, since the day's first swipe or answer) plus 60 s is cut to that.
- `goalReached` is true once `seconds >= dailyMinutes × 60`. A reached day stays reached when the goal is raised later. A lowered goal counts from the next send.
- **The streak** (here and in `GET /v1/review/summary`): a day the app sent practice time counts only when its goal was reached. A day with no practice time sent (an older app, every day before this change) counts when it has a swipe, as before.
- `GET /v1/review/summary` also has **`goalMinutes?`**, **`practiceSeconds?`** (0 when none was sent today) and **`goalReached?`**.
- New words a day are not changed by the minutes.

## 6. Profile
`GET /v1/memory` →
```json
{ "byStage": [40, 62, 48, 41, 29, 140], "new": 40, "learning": 180, "mastered": 140, "gapsInDays": [3, 7, 30, 30, 90],
  "unseen?": 28, "planted?": [12, 62, 48, 41, 29, 140], "waitsInDays?": [1, 3, 7, 30, 30, 90] }
```
`byStage[0]` is new, `byStage[5]` is mastered. It counts the words of prepared decks only (no removed words, no "Too easy" words, no skeleton decks). `gapsInDays` are the days a word waits at stage 1 to 5; the diagram labels its four arcs with the first four.
**(Item 107, 2026-12-09)** `byStage[0]` and `new` hold the words not met yet **and** the seeds together (as old apps expect). The new optional fields tell them apart: **`unseen`** = words not met yet; **`planted`** = 6 numbers, the planted words at stage 0 to 5 (`planted[0]` = seeds); **`waitsInDays`** = the days a word waits at stage 0 to 5. `gapsInDays` has the new waits of stage 1 to 5.

`GET /v1/profile` → the learner as the Profile tab shows them (`404 { "error": "no_profile" }` before onboarding):
```json
{ "learningLanguage": "en", "nativeLanguage": "es", "learningName": "English", "nativeName": "Spanish",
  "level": "intermediate", "cefr": "B1", "planLevel": "B1", "goal": "work", "goalOther": null, "exam": null,
  "wordsPerDay": 10, "dailyMinutes": 4, "appLanguage": null,
  "name": "Maya", "occupation": "designer", "targetDate": "2027-01-20", "targetNote": "Be ready for my interview" }
```
- **`planLevel` (b20-level-fit, 2026-12-12):** the level the plan uses: the word test (`cefr`) when it is higher than the pick (`level`, Hamid 2026-12-13); a test two or more levels lower moves the pick one level toward it; one lower or the same: the pick (`docs/vocab-engine.md` 2.6). `cefr` stays the test's own level. Profile shows `planLevel`. `POST /v1/word-test/estimate` takes an optional `level` (the pick) and then also answers `planLevel`; without `level` the answer is as before.
- `PUT /v1/profile/words-per-day` `{ "wordsPerDay": 5 | 10 | 15 }` and `PUT /v1/profile/app-language` `{ "appLanguage": "native" | "target" }` → the same shape. Each changes one value and keeps every other answer. Anything else → `400 { "error": "bad_request" }`.
- **(b20-practice-minutes)** `dailyMinutes` is 2, 3 or 4; a learner with none saved reads 4. `PUT /v1/profile/daily-minutes` `{ "dailyMinutes": 2 | 3 | 4 }` → the same shape (`404 no_profile` before onboarding). `PUT /v1/profile` takes `dailyMinutes?` too; left out, the saved minutes stay. Kai's onboarding prompt names the minimum instead of words a day.
- `DELETE /v1/me` → `204`. Delete account: every row of the caller is deleted in one transaction (profile, plan, decks, cards, quick checks, review history, Kai messages and notes, word test results, widget plan, and the pictures no other learner's card shows). Word sounds stay. `204` also when there was nothing to remove. The same token used again starts as a learner with nothing.
- "Translations in chat" is the chat's own switch: `PUT /v1/kai/chat/translation` (V1).
- **Built by stream C** (`apps/server/src/profile/`). Is the learner a guest: `GET /v1/me`.

## 7. Word voice (stream G)
A card carries `voiceUrl?`: the full address of the word's sound, a small MP3 (`GET /voices/<id>`, no login, kept by the phone for a year). It is in `ReviewCard` (the round), in each card of `GET /v1/decks/{id}` and belongs in `GET /v1/cards/{id}`. It is left out until the file exists. The file is made once on the server and kept, one per language and text. With no file, or a file that does not load, the app falls back to the phone's own voice, as in V1.

- **App:** every speaker calls `sayWord(word, voiceUrl)` and a screen that shows a card calls `loadVoice(voiceUrl)` when the card shows (`apps/mobile/src/review/speak.ts`). Nothing else.
- **Server:** whoever saves new cards starts the sounds: `voiceJobs.start({ deckId })` for a deck (it does the cards with no sound, so it is safe to call again) or `voiceJobs.start({ cardId })` for one card (`apps/server/src/voice/jobs.ts`; in a job of your own call `ensureVoice(deps, cardId)` or `ensureDeckVoices(deps, deckId)` from `voice/voices.ts`). It never waits and never throws. A store that reads cards sends `voicePath(card.voiceId)` (`voice/store.ts`) and the route makes it a full address with `voiceUrl(origin, path)` (`voice/routes.ts`).

## 8. Kai in onboarding (stream E)
Changed by stream E when it was built (2026-12-02): the onboarding chat has its own small route, not the turn routes of the Kai chat, and the app builds the plan box itself from `GET /v1/plan`.

`POST /v1/kai/onboarding` `{ "turns": [ { "from": "kai | user", "text": "…" } ] }` → `KaiOnboardingReply`
```json
{ "done": false,
  "lines": [ { "text": "What do you **do**?", "translation?": "¿A qué te dedicas?" } ],
  "options?": [ { "text": "Words for my interview", "translation?": "Palabras para mi entrevista" } ],
  "answers": { "occupation?": "Product designer", "goal?": "Talk with clients without stress", "targetDate?": "2027-01-20", "targetNote?": "…", "firstWords?": "…" } }
```
- The app sends the questions and answers so far (none for the first question; a Kai turn is Kai's lines joined by a space). The server keeps nothing: one call is one model call to the strongest model.
- `lines`: 1 to 3 short lines in the language being learned; the last one is the question. `translation` is the same line in the learner's own language (left out when it would be the same).
- `options`: only when most people would pick one, 2 to 4 of them. Open questions have none.
- `done: true` after 2 to 4 answered questions (never more than 4): `lines` is then a short closing line or empty, and `answers` is what Kai read. `answers` is filled on every turn with what is known so far. **Round 2: the goal question.** Kai's first question is the job, and its **second question is always the goal question** (what the learner wants to reach in the next 3 to 6 months, in Kai's own words, with 2 or 3 options). `answers.goal` is the answer in short, for every picked goal; the app saves it as `goal` with `PUT /v1/profile/chat`. Kai asks for a date only when the goal has a day and never pushes for one. `targetDate` and `targetNote` come only for the goals exam, travel, move abroad and work.
- `409 { "error": "no_profile" }` before `PUT /v1/profile`. `502 { "error": "kai_unavailable" }` when the model fails twice: the app then asks its built-in questions (job, goal, what first; the goal one only when fewer than two questions were answered).
- **Order in the app:** `PUT /v1/profile` → the name: `PUT /v1/profile/chat { name }` → the turns → `PUT /v1/profile/chat` with `answers` → `POST /v1/plan` → `GET /v1/plan/status` every second → `GET /v1/plan`.
- **The plan box** ("Your plan is ready") is drawn by the app from `GET /v1/plan`: `deckCount`, `goalWords`, `wordsPerDay`, the sentence and the first deck with `kind = plan`. **Round 2, one line never two:** the box, "Making your plan", the plan pop-up and the buttons under the chat are in the learner's own language while the chat's translation switch is on (`sentenceIn.own`, each deck's `titleTranslation`) and in the learned language while it is off (`sentenceIn.learning`, `title`). After it the app shows no text box, only "Show the plan" and "Let's practice your first deck".
- Kai's fixed lines (hello, the name, "making your plan", "plan ready", "plan failed", the built-in questions `askJob`, `askGoal`, `askFirst`) are keys of `GET /v1/kai/script`, translated once per language and kept. The script grows: a kept line is always used, only the missing lines are translated and then kept, and a line that is not translated yet is English (`scriptReader` in `src/kai/script.ts`).

## 9. App text (F1, F2)
No route. The texts are files in the app: `apps/mobile/src/i18n/en.json` and one file per language. Keys are stable; English is the source.

## 10. The Kai chat behind the Kai button (stream H)
The chat keeps its V1 routes (`GET /v1/kai/chat`, `POST /v1/kai/chat/turns`, `PUT /v1/kai/chat/translation`, `POST /v1/kai/chat/messages/{id}/add-word`). **Built by stream H.** New:

**Options with translations.** `GET /v1/kai/chat` and a turn carry `choices`, the same options as `options` with more in them:
```json
{ "text": "Show my plan", "translation": "Ver mi plan", "action": "show_plan" }
```
- `translation` is the option in the learner's own language (null when Kai gave none). With the translation switch on the app shows only `translation`; with it off only `text`. The tapped text is what the app sends.
- `action` is null or `show_plan`. On `show_plan` the app sends nothing: it closes the chat and shows the Decks tab.
- `GET /v1/kai/chat` also has `menu`: the four options of the chat (Change my plan, Make my own deck, Add a word, Ask a question), as Kai wrote them in its last opening, or in English. The app shows them when the chat opens and `choices` is empty.
- `options` (texts only) stays for older app versions. `translationOn` starts `true` for A0, A1 and A2 (Brand new, Beginner and Some basics when there is no level yet), `false` from B1 (A2: Hamid, 2026-12-14). A learner who kept their own language (`appLanguage: native`) starts `true` at every level, whatever the word test says; any other learner who picked Intermediate or Advanced starts `false`, also when the word test is lower (both Hamid, 2026-12-29). A saved choice wins.

**The opening.** `{ "open": true }` gives Kai's short lines (hello, what Kai can do, "What do you need?") and the four options as `choices`. At most once in 12 hours, as in V1.

**A plan change.**
1. The learner says what they want. Kai's line comes back with `planChange: { "id": "uuid", "state": "working", "told": false }` on the message. The server changes the plan in a background job (about half a minute with the real models).
2. The app asks `GET /v1/kai/plan-changes/{id}` → `{ "id", "state": "working | done | failed" }` every 2 seconds. `404` for an unknown change. A change that never ended reads `failed` after 10 minutes.
3. When it is not `working` any more the app sends the turn `{ "event": "plan_changed", "changeId": "uuid" }`. Kai says how it ended, once (a second event brings no messages). `409 { "error": "change_not_ready" }` while it is still `working`, `404` for an unknown change.
4. Kai's first line of that turn has `planChanged`:
```json
{ "state": "done | failed", "added": ["Cooking at home"], "harder": 8, "changed": 0, "removed": ["Travel problems"] }
```
   `added` and `removed` are deck titles; `harder` and `changed` are numbers of decks. With `done` the app draws the "What changed" card under that line, and the turn's `choices` are "Change something else" and "Show my plan" (`action: show_plan`). With `failed` there is no card: the plan is as it was.
- Only plan decks that are not started (no word swiped) and are not being prepared right now can change. A changed deck is a **new deck** (a new `id`) in the old one's place, in state `skeleton`; the server prepares it again when it is among the deck in use and the next two. Own decks, single-word decks and started decks never change.
- One change at a time per learner; while one runs, a new request starts nothing. No limit on how many changes.
- After reading the chat again (a restart): a message whose `planChange.told` is false is a change Kai has not spoken about yet. The app goes on from step 2.

**A single word.** A word card has `addToLabel` and the answer of `add-word` has `deckLabel`: the deck's name as the Decks tab shows it ("Random words · December"). `addTo` and `deckTitle` are the saved title ("Random Words 1") for older app versions.

**An own deck** is made as in V1 (`POST /v1/decks/{id}/generate`). It gets its place right after the deck in use the next time the plan is read.

## 11. Examples in Make a sentence (round 2, stream R4)
No new route and no new field for the app. `POST /v1/cards/{id}/use-it` and `POST /v1/cards/{id}/ask` answer as before.
- An example sentence in Kai's answer is **never the card's own example and never one Kai gave for that card before**, in this chat or an earlier one.
- The server keeps the examples it gave per card (table `card_examples`). Before it answers it gives the model the card's example and the kept ones, and checks the answer against them (the same words, or 8 words in 10 the same, is a repeat). A repeat is asked for again, at most twice; if all three tries repeat, the one least like the old examples is sent. The learner never gets an error for this.
- The model names the examples it gives (`examples`, not sent to the app); those are kept.
- The app's tap option "Show me an example" calls `POST /v1/cards/{id}/ask` with the question `Show me an example` (in English, whatever the chat language). The app never shows the card's own example there.
- `POST /v1/cards/{id}/use-it` with a typed ask for an example ("another example", "یک مثال دیگر": short, says "example" in some language, does not use the card's word) is not judged. It answers `good: false`, `movedUp: false`, the same `stage`, and Kai's lines with a new example. So old builds get this too.


## 12. Kai notices that the words are too easy or too hard (R1, round 2)
**Built by R1** (`apps/server/src/kai/notice*.ts`). The rules are in `docs/product.md` 7.2 and `docs/v2/round-2.md` 7.

`GET /v1/kai/notice` → `{ "notice": null }` or
```json
{ "notice": {
    "id": "uuid", "kind": "easy | hard", "step": 1,
    "lines": [ { "text": "I feel these words are **easy** for you. Is that right?", "translation?": "…" } ],
    "options?": [ { "key": "yes | no", "text": "Yes, too easy", "translation?": "…" } ],
    "changed?": [ "Decks one step harder: **8**" ],
    "changedTranslations?": [ "…" ],
    "planChanged?": { "state": "done", "added": [], "harder": 8, "changed": 0, "removed": [] }
} }
```
- **Step 1** (Kai asks, nothing changed): `lines` and the two `options`. **Step 2** (Kai changed the plan): `lines` (one line), `changed` (the lines of the "What changed" card), `planChanged` (the same shape as in the Kai chat, section 10, so the app can draw the same card) and no `options`: the app shows "Show my plan" itself.
- `text` is in the language being learned; `translation` is the same line in the learner's own language, left out when it would be the same. `changedTranslations` is `changed` in the learner's own language, in the same order, left out when it would be the same.
- The same notice comes back until it is answered (step 1) or seen (step 2). While a plan change runs there is no notice; it comes when the change is done. A change that failed brings no notice.
- **When there is a notice (build 18, 2026-12-09):** the last 20 swipes on new words show a clear sign (8 or more Too easy with at most 2 Hard, or 10 or more Hard). Never before 20 swipes, and at most one notice in 7 days (`docs/product.md` 7.2). Nothing changed in the shapes.
- The server looks for a sign after every swipe on a new word and on every `GET /v1/kai/notice`. Call it when "All cards done" shows and when the Decks tab opens.

`POST /v1/kai/notice/{id}/answer` `{ "key": "yes | no" }` → `{ "lines": [ { "text": "…", "translation?": "…" } ] }` (step 1). The notice is then closed.
- `404 { "error": "not_found" }` for an unknown notice, `409 { "error": "notice_closed" }` when it was answered before or is a step-2 notice, `400 { "error": "bad_request" }` for another key.

`POST /v1/kai/notice/{id}/seen` → `204` (step 2: the learner saw the card). `204` again when it is sent twice. `404` for an unknown notice.

The fixed lines are keys of the Kai script (`GET /v1/kai/script`): `noticeEasyAsk`, `noticeHardAsk`, `noticeEasyYes`, `noticeHardYes`, `noticeNo`, `noticeEasyWatch`, `noticeHardWatch`, `noticeKeep`, `noticeEasyChanged`, `noticeHardChanged`, `noticeChangedAdded`, `noticeChangedHarder`, `noticeChangedEasier`, `noticeChangedOther`, `noticeChangedRemoved`. They are translated once per language like the others. The app does not need to read them: the notice comes ready to show.

### 12b. Kai's message, flow 2 (R9, round 4)
The rules are in `docs/v2/round-4.md` part B. Only an app that asks for it gets flow 2: `GET /v1/kai/notice?flow=2`. Without `flow=2` every route answers exactly as above (round 2), so the builds that are out keep working. One learner has one message at a time, whatever the flow.

`GET /v1/kai/notice?flow=2` → `{ "notice": null }` or
```json
{ "notice": {
    "id": "uuid", "kind": "easy | hard", "step": 1, "part": "tell | ask | changed",
    "lines": [ { "text": "I see these words are **easy** for you. I'm watching your next **20** words. …", "translation?": "…" } ],
    "options?": [ { "key": "ok | yes | no", "text": "OK 👍", "translation?": "…" } ],
    "changed?": [ "Decks one step harder: **8**" ], "changedTranslations?": [ "…" ],
    "planChanged?": { "state": "done | failed", "added": [], "harder": 8, "changed": 0, "removed": [] }
} }
```
- **`part: "tell"`** (step 1): Kai only tells. `options` is one option, `ok` ("OK 👍"). Nothing to answer.
- **`part: "ask"`** (step 2): Kai asks. `options` are `yes` ("Yes, change them") and `no` ("No, keep them").
- **`part: "changed"`** (step 2, after a yes): the plan change ended. `planChanged.state` `done`: one line, the "What changed" card (`changed`, `planChanged`), and the app shows "Show my plan". `failed`: one line ("I could not change your decks this time…"), no card. It comes only after a yes from a flow-2 app.
- `step` is 1 for `tell` and 2 for `ask` and `changed` (an older reader keeps working).
- Show it between rounds only (after the round card, before the next round), and when the Decks tab opens (the dot on the Kai button).

`POST /v1/kai/notice/{id}/seen` → `204`: the learner opened the message.
- `tell`: Kai starts watching the next 20 new words from now. The message is done (it never needs an answer). Seen twice: nothing more.
- `ask`: counts one showing. It stays open until it is answered. **After the 3rd showing that was not answered it closes as a "no"** (quiet for 7 days): the next `GET` has no message. So send `seen` once each time the message is shown.
- `changed`: the message is closed (as in round 2).

`POST /v1/kai/notice/{id}/reply` `{ "key": "ok | yes | no" }` → `{ "lines": [ { "text", "translation?" } ], "planChange?": { "id": "uuid", "state": "working" } }` **(new route)**
- `ok` on `tell`: the same as `seen`. `lines` is empty.
- `yes` on `ask`: the plan change starts (the same job as "Change my plan": only decks that are not started). `lines` is Kai's "OK, I'm changing your decks now…" and `planChange` is the change. Ask `GET /v1/kai/plan-changes/{id}` every 2 seconds (section 10); when it is not `working` any more, `GET /v1/kai/notice?flow=2` gives the `changed` message: draw the card, then send `seen`. With no deck that can change (or the learner's own change runs right now) there is no `planChange`, `lines` says so, and the message is closed (quiet for 7 days).
- `no` on `ask`: `lines` is "OK, we keep going." The message is closed, and Kai is quiet for 7 days.
- `404 { "error": "not_found" }` for an unknown message. `409 { "error": "notice_closed" }` when it was answered before, or the key does not belong to its part (`ok` on `ask`, `yes` on `tell`). `400 { "error": "bad_request" }` for another key.
- `POST /v1/kai/notice/{id}/answer` (round 2) answers `409` for a flow-2 message.

**Typed text** (round 4, B3): the message chat sends what the learner types to the Kai chat, `POST /v1/kai/chat/turns` `{ "text": "…", "noticeId": "uuid" }`. The answer is a normal turn (section 10): Kai's lines, and a plan change when the learner asked for one (then `planChange` on the message, and the app goes on as in the Kai chat: poll, then `{ "event": "plan_changed", "changeId" }`). Kai is told what the message said. On an `ask` message the text counts as the answer: the message is closed (quiet for 7 days). On a `tell` message the watch goes on. A `noticeId` that is not the learner's open message is ignored (the turn is a normal turn).

**V3 batch 0 (Hamid, 2026-12-08), wins over the lines above:** the count is one round (10 new words; easy = 4+ Too easy, hard = 5+ Hard), and **the plan never changes**: no step 2 is started any more. Step 1 of **too easy** is `part: "tell"` with the line `noticeEasyNext` ("…I'll make your next **10 cards** a bit harder.") and one option `ok` with `noticeCool` ("Cool, I'll keep swiping 👍"); `seen` or `ok` starts the watch. Step 1 of **too hard** is `part: "ask"` (still `step: 1`) with `noticeHardNextAsk` and the options `yes` (`noticeHardNextYes`) and `no` (`noticeHardNextNo`); `seen` starts nothing; `reply yes` → `lines` `noticeHardNextDone`, the watch starts; `reply no` → `noticeHardNextKeep`, closed, quiet 7 days; `ok` → `409`; typed text closes it (quiet 7 days). While a notice is `watching` (kind `easy` or `hard`, from `countFrom`), the card picker makes the next 10 new cards harder or easier. After those 10, the watch ends (same sign: quiet for 7 days; sign gone: the count starts again). Same routes and shapes: the builds that are out keep working.

New lines of the Kai script (made like the other notice lines): `noticeEasyTell`, `noticeHardTell`, `noticeOk`, `noticeEasyAskChange`, `noticeHardAskChange`, `noticeChangeYes`, `noticeChangeNo`, `noticeChanging`, `noticeNoChange`, `noticeChangeFailed`.

**b20-level-fit (Hamid, 2026-12-12), wins over the lines above (server B; additive, older apps keep working):**
- `GET /v1/kai/notice?flow=3` (the build-20 app): also the first-round message. After the first 10 real swipes on new words (when the app asks, or after the round's 2 quick checks, or at 20 swipes) the notice has `"firstRound": true` and `kind` `easy`, `hard` or the new `fit` (about right). Easy and hard are `part: "tell"` with option `ok`; `fit` has options `ok` and the new key `plan` ("Change my plan"). `plan` is never sent to `/reply`: the app sends its text to `POST /v1/kai/chat/turns` with `noticeId`, which closes the message. Flow 2 gets first-round easy and hard but never `fit` (closed for it); flow 1 gets no first-round message. The first-round message starts no quiet time, and the 20-swipe notice counts only swipes after the first round.
- Easy and hard (first round or 20 swipes) start the **deck-fit check**: the next 6 decks that are not started are judged one by one; at most 3 change, 5 words each. Too easy starts it at once (`part: "tell"`, `noticeEasyCheck`); too hard asks (`noticeHardCheckAsk`, options `yes` "Yes, please" / `no`), and `yes` answers with `planChange`. The next 10 new words are no longer swapped (`next-cards` is gone).
- The later card (`part: "changed"`) has `planChanged.easier` (decks made easier) and `planChanged.kept` (decks that already fit). `planChanged.changed` still counts easier decks too, for older apps. Lines: `fitChanged` (something changed), `fitKept` ("Your other next decks already fit you."), `fitNone` (nothing needed to change).
- `plan_changes.source`: `kai` (the chat), `first_round` or `notice`; the check's signal is kept in `request` as JSON. `DECK_FIT=false` switches the check and the first-round message off.
- New script keys: `firstEasy`, `firstHard`, `firstFit`, `noticePlanChange`, `noticeEasyCheck`, `noticeHardCheckAsk`, `noticeHardCheckYes`, `noticeHardCheckDone`, `fitChanged`, `fitKept`, `fitNone`. The older keys stay for older apps.

## 13. The Kai tab (round 5, R11)
The rules are in `docs/v2/round-5.md` part A. **Built by R11** (`apps/server/src/kai/`). The Kai tab is **one chat**: it reads and writes the same messages as section 10 (`GET /v1/kai/chat`, `POST /v1/kai/chat/turns`). Everything below is added; an app that does not use it (TestFlight builds 2 to 5, the Android APK, V1) gets exactly what it got before, except that the day's opener lines are in the chat it reads (they are normal Kai lines with `choices`).

### 13a. The daily opener
`POST /v1/kai/opener` (no body; send `X-Time-Zone`) → `KaiOpener`
```json
{
  "opener": { "id": "uuid", "kind": "fun_fact | quiz | praise | about_day | which_right | culture | sentence | fill_gap | yesterday | new_word | streak | teach_word | teach_deck", "day": "2026-12-05", "answered": false, "word?": "postpone", "cardId?": "uuid" },
  "messages": [ KaiMessage ],
  "removed": ["uuid"]
}
```
- The app calls it **every time the Kai tab opens** (after or at the same time as `GET /v1/kai/chat`). The **first call of a review day** (04:00 cutoff, the learner's `X-Time-Zone`) makes that day's opener: one fast-model call (Claude Haiku 5.5, about 2 to 4 seconds). Every later call that day gives the same opener back, with no model call.
- `messages` are the opener's Kai lines (1 to 3; 3 only for A0), the same rows `GET /v1/kai/chat` shows at their place. Kai's last line has `choices` (2 or 3 tap buttons) and `opener: { "id", "kind" }`. Append them to the chat when they are not in it yet (match by `id`).
- **One opener at a time.** An opener of an earlier day that was **never answered** is replaced: its lines are removed from the chat for good (`GET /v1/kai/chat` never shows them again) and `removed` lists their message ids, so the app takes those bubbles out. An answered opener stays in the history. `removed` is empty on every other call.
- `opener: null` (and empty lists) only before `PUT /v1/profile` (no profile). When the model fails, the server still gives an opener: a `quiz` it makes itself (script line `tabQuizAsk`), or, when the learner has too few words for a quiz, the `new_word` kind from fixed lines of the Kai script. It never answers `502`. (Before 2026-12-07 the fallback was always `new_word`.)
- `answered`: the learner tapped one of its buttons or typed after it (13b).
- `word` and `cardId`: the learner's word the opener is about (`fun_fact`, `quiz`, `sentence`; `praise` names two words in its text and has no `cardId`). `new_word` has neither.

**The daily note (Kai chat step 1, 2026-12-14; `openspec/changes/kai-daily-note`).** With `KAI_NOTE` on (the default) the day's message is a note, and everything is add-only for old builds:
- `opener.kind` has one more value, **`note`**, and two new optional fields: **`noteKind?`** (`partner | opposite | phrase | close_word | second_meaning | common_mistake | family | other_meaning | idiom | register | origin | usage | culture | memory_trick | safe`) and **`asks?`** (true when the note ends with "write one sentence"). `word` and `cardId` are the learner's word. A build that does not know `note` shows it like any opener: 1 or 2 Kai lines (3 with the ask), the last one with `opener` and 2 or 3 `choices`. A note line has **no word card**.
- **Made ahead.** A job (queue `kai-note`, one per learner and day) makes it: writer Claude Haiku 5.5 → code checks → checker Claude Sonnet 5.5 → one rewrite → the safe note (script line `noteFallback` + the card's example). `GET /v1/kai/dot` and this route start the job. This route **waits 25 seconds at most**, then saves and gives the safe note. Never `502`.
- The other kinds that are still made: `teach_word`, `teach_deck`, `streak`, `praise` (only when the learned words pass 10, 25, 50, 100, then every 100), `yesterday` (at most once in 7 days, when the learner wrote the day before), `new_word` (no learned word yet). `fun_fact`, `quiz`, `about_day`, `which_right`, `culture`, `sentence`, `fill_gap` are no longer made as the day's message.
- **Replaced or kept:** a message of an earlier day that was **never read and never answered** is replaced (`removed`, as before). Read = the Kai tab was opened (`tab_opened`, 13e) on its day, or within 60 seconds before it was saved. `removed` is now the same on every call of that day (it was empty after the first call).
- **Choices under a note** (part A): `noteExample` "Show me an example" (not under the safe note), `tabWordSentence` (A2 and up), `tabQuiz`; under a note that asks: `replyExample`, `replySkip`. A tap on "Show me an example" is answered by the server with the checked example, no model call.
- `KAI_NOTE=false`: the kinds below take turns as before, and none of the above happens.

**The kinds.** The server picks one per day and turns them in this order, skipping a kind that cannot be made for this learner: `fun_fact` → `quiz` → `praise` → `about_day` → `which_right` → `culture` → `sentence` → `fill_gap` → `yesterday` → `new_word` (Hamid, 2026-12-07, the Kai chat review). On day 7, 30, 100, 200 and 365 of a streak, `streak` comes in place of that day's kind. Kai only uses the learner's own words: today's words, Hard words, words of their decks.
- **Personal** (2026-12-07): the model is told the learner's goal, job (`occupation`), interests, streak, Kai's 3 newest notes and the last 6 lines of the chat before today. The name is given every other day only, and the opener does not start with "Hello, NAME".
- `fun_fact`: a short fact about one of the learner's words (where it comes from, a funny use). The line carries the word card (`word`, see 13c). Buttons like "Tell me more" · "Quiz me".
- `quiz`: "Do you know *postpone*?" with **3 meaning buttons**, one right. The server keeps the right one; Kai's reply says if it was right.
- `praise`: real numbers, **counted by the server**, never by the model: words learned (stage 1 or more, not Too easy) and since when ("in 4 weeks"), and two of those words. A line whose numbers are not the server's is not used (the fixed script line is used then). Needs at least 5 learned words.
- `sentence`: "Make a sentence with *negotiate*". The word is due today and not reviewed yet when one is (Hard words first), so a good sentence can count. Buttons like "Show me an example" · "Not now". The learner's typed sentence is judged (13b).
- `new_word`: "Did you hear a new word today? Tell me and I'll add it." Buttons "Yes, one word" · "Not today", and "A word for my job" between them when the learner gave a job.
- `about_day`: a question about their day, job or interests that uses one of their words. Word card on the line. 2 buttons from the model.
- `which_right`: two short sentences with one of their words (due first), one with a typical mistake. The **server** makes the 2 buttons (the sentences, 40 characters at most) and keeps the right one. Without two good sentences the fallback quiz is used. No word card.
- `culture`: one small culture point about one of their words. Word card on the line.
- `fill_gap`: one sentence with `___` in place of one of their words (due first). The **server** makes 3 word buttons (the word and 2 other words of theirs) and keeps the right one. A line with no gap, or with the word in it, is not used (fallback quiz). No word card.
- `yesterday`: picks up the last talk (only when the learner wrote something before today). No word.
- `streak`: the streak, counted by the server (`GET /v1/review/summary`'s `streakDays`). A line with another number is not used (fallback quiz).

### 13b. Turns in the Kai tab
`POST /v1/kai/chat/turns` takes two new fields; the answer keeps the shape of section 10 with some new optional fields.
```json
{ "text": "…", "tab": true, "asked?": "add_word | make_deck", "manyWords?": true, "cardId?": "uuid" }
```
- **`tab: true`**: the turn comes from the Kai tab. Only then do the round-5 rules below hold. Without it a turn is exactly as before.
- `manyWords` (13g) and `cardId` (13i) are build 12 fields; an app that does not send them gets what it got before.
- **Kai chat step 1, part B (2026-12-14; `KAI_TALK`, on by default). It replaces "Every reply ends with something to answer" below.**
  - **Each choice may have `kind`** (optional string; lines saved before have none): `example`, `sentence`, `gap`, `quiz`, `add`, `about`, `more`, `try_again`, `better_way`, `another_word`, `skip`, `go_on`, `practice`; `answer` and `gap_word` are the buttons of a quiz and of a gap. An option the model wrote has no `kind`. The app still sends only the tapped `text`; the server finds the kind from the choices of Kai's newest line.
  - **2 or 3 `choices` on every tab answer**, also when the last line asks. Options that are only a thanks or an OK are dropped; more than 3 are cut to 3; fewer than 2 are filled (`src/kai/options.ts`). No choices: `action: "review"`, a plan change, a `words` list with words to add. Exactly one (`go_on`): a closing.
  - **Answered by the server, no model call:** `example` (the note's checked example), `gap` (two lines: Kai's question and the card's example with `___`; 3 `gap_word` choices; the tap is answered like a quiz, never a `review`), `quiz` / "Quiz me on {word}" (the note's word), `add` (a `word` card of the note's second word, `added: false`), `sentence` under a note, `try_again`, `another_word` (a line with `sentence`, then the typed text is judged).
  - **The closing** (`src/kai/stop.ts`): the server counts the learner's tab turns after the day's note on `kai_openers.turns`. The answer to turn 3 (turn 4 after a sentence that needs a fix) ends with a line that does not ask and has the one choice `go_on` ("Keep going"). A tap on it starts the count again (the next closing is 4 turns later). A counted turn's answer has **`turn`** (optional number: this turn's number after the note, 1 or more), which the app only puts in its events. Turns with `cardId` or `asked`, and turns after a line of `source` `card` or `notice`, are not counted and stop the count for that day.
  - **After a judged sentence:** not good: choices `try_again`, `better_way`, `another_word`, and the line keeps `sentence`. Good: the judge's question (no kind), `better_way`, `another_word`. `review` is unchanged.
- **Every reply ends with something to answer**: Kai's last line ends with a question, or the turn has 2 or 3 `choices`. When the model gives neither, the server adds 2 fixed `choices` from the Kai script (`tabMore`, `tabQuiz`; after a sentence ask `replyExample`, `replySkip`; after a word card `tabUseIt`, `tabQuiz`). A turn with `action: "review"` or one that starts a plan change gets none (2026-12-07). An opening (`open: true`) and events (deck ready, plan changed) keep their own options.
- **Answering the opener**: when today's opener is not answered and its line is Kai's newest line, the learner's text (a tapped button or typed text) answers it. It is then `answered`, and Kai is told what the opener asked (and, for `quiz`, `which_right` and `fill_gap`, the right answer, and whether the learner tapped a button: a typed "👍" is never called right).
- **"Quiz me" is a quiz in the chat** (2026-12-07): the text "Quiz me" or "Another quiz" (tapped or typed, in the chat language or English) gets a quiz the server makes, with no model call: Kai's line `tabQuizAsk` ("Do you know **postpone**? Tap its meaning") and 3 meaning `choices` (a due word first, a different word each time). A tap on one of them gets `tabQuizRight` or `tabQuizWrong` with the meaning, and the buttons "Another quiz" · "Practice in Review". "Practice in Review" gets `tabGoPractice` and `action: "review"` (no buttons). A learner with too few words gets a normal Kai turn. The chat quiz does not count as a review.
- **`asked`**: the learner tapped "+ Add a word" or "+ Make your own deck" and the app showed its own question at once (fixed app text, no model call). Send the learner's answer with `asked`. The server first saves Kai's question as a Kai line (the Kai script lines `tabAskWord`, `tabAskDeck`, in the learned language with their translation) and then the turn, so the chat reads right after a restart. Kai then adds the word (a word card, 13c) or offers the deck ideas (section 10, "An own deck"), as when the learner asks in their own words.
- **A sentence that counts as a review**: a Kai line can ask for a sentence with one of the learner's words. It then has `sentence: { "cardId": "uuid", "word": "negotiate" }` (the `sentence` opener has it, and Kai may ask in a reply: "Want to try a sentence?"). The **next typed text** (not a tap on one of the line's `choices`) is judged like Make a sentence (`POST /v1/cards/{id}/use-it`, the same judge and the same Kai lines). The turn then has
  ```json
  "review": { "cardId": "uuid", "word": "negotiate", "good": true, "counted": true, "stage": 3 }
  ```
  - `good`: the sentence is good. `counted`: it counted as a review, **the same as a Got it swipe in the round** (up one stage, history row `use_it`), only when the word could be swiped today (due today, not swiped or answered yet today), once per word a day. `stage`: the word's stage after it. Kai's lines say what was good or what to fix, and end with something to answer.
  - A sentence that is not good changes nothing. Asking for an example ("another example") is not judged: Kai gives a new example (section 11).
  - Only a try is judged (`src/kai/sentence-try.ts`, 2026-12-07): the text has the word or a form of it, or 3 words or more in the script of the word. Anything else ("hi again", "thanks", an emoji, a line in the learner's own language) is a normal turn, and Kai's new last line keeps the same `sentence`. The ask ends with the review day: a text on a later day is a normal turn.
  - A good sentence that counted is one of the round's words less: the next `GET /v1/review` has no card for it (a practice check of the round's fill may still ask it).
  - After a sentence that is not good, Kai's last line keeps `sentence`, with the buttons "Show me an example" · "Skip this word" (script `replyExample`, `replySkip`). After a good one: the judge's follow-up question as a button, then `tabMore` / `tabQuiz` to make 2.
- New optional fields on a `KaiMessage`: `opener?: { "id", "kind" }` (13a) and `sentence?: { "cardId", "word" }` (above). The turn answer's new optional field: `review?` (above).
- The daily limit of turns is as today: **200 learner messages in 24 hours** (`429 too_many_messages`). Taps on the opener's buttons count as messages.

### 13c. "+ Add to my words"
- **Every word Kai explains carries its word card** in the Kai tab: in an answer, and on the `fun_fact` and `sentence` openers (not on a `quiz`: the card would show the answer). It is the `word` field of section 10 (`word`, `translation`, `example`, `exampleTranslation`, `addToLabel`, `added`, `already`). One word card per Kai line.
- The app shows "+ Add to my words" under it. A tap is `POST /v1/kai/chat/messages/{id}/add-word` (section 10, unchanged): the word goes to "Random words · <month>" and comes in the next round. The answer has `deckLabel` and `already`.
- A word the learner already has (in any deck, not removed, not Too easy) comes with `already: true` from the start: the app shows "In My words" and no add button.
- In a tab turn, the line that carries a card on a word the learner does **not** have yet is the script line `tabAddWord` ("Want to add **negotiate** to your words?"), in place of Kai's own line for the card. A card on a word they have keeps Kai's line. Turns without `tab` are as before.

### 13d. The dot on the Kai tab
`GET /v1/kai/dot` (send `X-Time-Zone`) → `{ "dot": true, "opener": "new | waiting | null", "notice": false }`
- `opener: "new"`: today's opener is not made yet (it is made when the tab opens). `"waiting"`: it was shown and is not answered. `null`: answered, or no profile.
- `notice`: Kai's message after a round waits (section 12b, `GET /v1/kai/notice?flow=2` has a notice).
- `dot` = `opener` is not null, or `notice` is true. No model call; cheap to call when the app comes to the front and after each round.
- **Kai chat step 1 (2026-12-14):** the answer has one more field, **`note: "making" | "ready" | "read" | null`** (null with `KAI_NOTE=false` or no profile). `making`: today's message is being made (this call started the job; ask again in about 10 seconds). `ready`: it is saved and not read. `read`: read or answered. **`dot` = `note` is `ready`, or `notice` is true.** Still no model call in the request. With `KAI_NOTE=false` `dot` keeps the formula above.

### 13e. Counting (A6)
`POST /v1/kai/events` `{ "name": "tab_opened" }` → `204`. The app sends it each time the Kai tab is opened. Any other name → `400`.
- The server counts the rest itself: `opener_shown` (the first time a day's opener is given to the app; with its `kind`), `opener_answered` (with its `kind`, and `tapped` or `typed`), `word_added` (add-word on a Kai line; `fromOpener` when it was the opener's line), `deck_made` (a deck Kai offered in the chat is generated).
- Kai chat step 1: `tab_opened` also marks today's message **read** (`kai_openers.read_at`). New counted events: `note_checked` (`kind`, `verdict` = `pass | rewritten | fallback`, `tries`) once per note, and `note_read` (`kind`) the first time a note is read. `opener_shown` of a note also has `noteKind`. No line of Kai or the learner is in an event.
- Part B: `option_tapped` (`kind`; `model` = an option the model wrote, `old` = a line from before), `sentence_judged` (`good`, `counted`), `chat_closed` (`turns`). No learner text and no Kai line is in them.
- Kept in the table `kai_events` (learner, name, time, details). Nobody reads them in the app. Read them with `npx tsx scripts/kai-events.ts [--days 7]` (per name and details: how many times, by how many learners).
- Delete account removes them.

### 13g. Several words in one line (build 12, item 93)
- **Build 18 (item 125):** the same `words` list also answers a request for several phrases ("four phrases to say…"), with as many entries as asked for. No new field.
- The turn body takes **`manyWords: true`** (with `tab: true`): the app can show several words under one Kai line. Only then may Kai answer with a list; an app that does not send it gets one word card as before (for the first word, when the model gave a list anyway).
- A `KaiMessage` then has **`words?: KaiWord[]`** (2 to 10, the shape of `word`: `word`, `translation`, `example`, `exampleTranslation`, `addTo`, `addToLabel`, `added`, `already`) and no `word`. A word the learner has comes with `already: true`. A bad entry is dropped, a word named twice shows once; one good word left = a normal `word` card.
- Kai's line over a list with words to add is the script line `tabAddWords` ("Here are your **{count}** words. Shall I add them all?"; `count` = the words the learner does not have). It is a question, so no filler `choices` come with it.
- **`POST /v1/kai/chat/messages/{id}/add-words`** (no body) → `200 { "words": [{ "word", "deckId", "deckTitle", "deckLabel?", "count", "already" }] }`: every word of the line, in its order, each added like `add-word` (the newest Random words deck with room, a new one when full; a word they have is `already` and not added). Safe to repeat: the second call gives the first answer. `404 not_found` (not the caller's message, or not an id), `409 no_word` (the line has no list). Pictures and sounds are made in the background; each word really added is counted (`word_added`).

### 13h. The teaching moments (build 12, item 94)
- Two more opener kinds in `POST /v1/kai/opener`: **`teach_word`** and **`teach_deck`**. Fixed lines of the Kai script, no model call: `teachWord` with the chips `openerNewWordJob` (only with a job) · `teachWordSurprise` · `teachLater`; `teachDeck` with `teachDeckTravel` · `teachDeckFood` · `teachDeckWork`. They are normal opener lines (`choices`, `opener: { id, kind }`), so an app from before build 13 shows them too.
- The rules (`apps/server/src/kai/teach.ts`): only for a learner who never added a word of their own (no card in a Random words deck, ever) or never made a deck of their own (a deck outside the plan that was generated). Once they did it, it is never taught again. `teach_word` first. Not on a streak day. At most one teaching moment in 2 days, the same one again after 14 days, 3 times at most. **Day 1** (Hamid, 2026-12-09): the learner's first opener ever (no `kai_openers` row before it) is always a teaching moment; the 2 days do not count there (`firstDay` in `mayTeach`), the other rules do, and it is one of the 3 times. The lesson takes the day's place; the kinds' turn goes on the next day where it was.
- The learner's answer is a tab turn (13b): Kai is told what it asked, and gives the word card (or the list, 13g) or 1 deck idea.
- **Kai's plan**: in a text turn, when a lesson is allowed by the same rules, the prompt says so and Kai may bring it up; it then sets `taught: "add_word" | "make_deck"` on its answer. Any other value, or a lesson that is not allowed now, is dropped.
- Every teaching moment is one `kai_events` row: `taught` with `{ "what": "add_word" | "make_deck", "by": "opener" | "kai" }`.

### 13i. Kai is one chat, with a memory (build 12, item 95)
Lines said in other places are saved into the same `kai_messages` thread, so `GET /v1/kai/chat` shows them in order and Kai reads them. A `KaiMessage` has two new optional fields: **`source?: "onboarding" | "card" | "notice"`** (where the line was said; left out = the Kai chat) and **`card?: { "cardId", "word", "translation", "stage" }`** (the card the line is about: the word chip under it).
- **Onboarding** (`POST /v1/kai/onboarding`, section 8): when the answer is `done: true`, the request's `turns` and Kai's last `lines` are saved with `source: "onboarding"`, **once per learner** (a second `done` saves nothing). Kai's earlier lines have no translation (the route never got them). They do not count as a visit: Kai's first hello in the chat is still a first visit.
- **The Kai button on a card**: the turn body takes **`cardId`** (with `tab: true` and `text`; else `400`). The server first saves Kai's line about the word (script `tabAboutWord`, "Let's look at **{word}**. What do you want to do with it?", with its translation) with `source: "card"` and `card`, then the turn; Kai is told the word and its meaning. A card that is not the caller's is ignored (a normal turn). The app shows the same line itself at once, as with `asked`.
- **Make a sentence and questions on a card** (`POST /v1/cards/{id}/use-it`, `/ask`): after a good call, the learner's text and Kai's lines (with translations) are saved with `source: "card"` and `card`. Kai's ask (`useItWrite`) is saved before them when the thread's newest line is not about that card. A failed save never fails the call.
- **Kai's message after a round** (section 12b): a text typed in the message chat (`noticeId`) saves Kai's message before the learner's line, once (`source: "notice"`). `POST /v1/kai/notice/{id}/answer` and `/reply` take an optional **`text`** (the option as the learner saw it, 200 characters at most): with it, Kai's message (once), that text and Kai's reply lines are saved. Without it (apps before build 13) nothing is saved.
- **Memory.** Nothing new is kept for it; on every turn the server reads (`apps/server/src/db/kai-memory.ts`) and tells Kai (`src/kai/memory.ts`): the answers of the first chat (`occupation`, `goal_answer`, `target_date`, `target_note`, `first_words`), Kai's notes (as before), the newest 20 lines of the thread with their place, its last 5 openers (kind, word, answered), how the learner behaves (review days with a swipe in the last 7 days; Got it / Hard / Too easy in the last 7 days; openers shown and answered in the last 14 days, tapped or typed; own words added, own decks made), and what was taught (13h).

- **Kai chat step 1 (2026-12-14):** Kai is told its last **10** daily messages (was 5), each with its note kind and read or not, and, when the learner's text names the word of an older note, that note's lines (2 notes at most). Each note row keeps `note_kind`, `asks`, `read_at`, `check` (verdict, tries, checker model), `second_word`, `learned` and the example (`kai_openers`, migration `0040_kai_note`).

### 13f. New lines of the Kai script
Kai chat step 1: `noteExample`, `noteGap`, `noteFallback`. Part B: options `tabTryAgain`, `tabBetterWay`, `tabAnotherWord`, `tabGoOn`, `noteAdd` ("+ Add “{word}”"), `noteQuiz` ("Quiz me on “{word}”"); Kai's lines `tabClose1` to `tabClose3` (the closing, picked by the day), `tabSentenceAsk`, `tabGapAsk`. Build 12: `tabAddWords` (13g), `teachWord`, `teachWordSurprise`, `teachLater`, `teachDeck`, `teachDeckTravel`, `teachDeckFood`, `teachDeckWork` (13h), `tabAboutWord` (13i).

`tabAskWord` ("Which word do you want to add?"), `tabAskDeck` ("What should your deck be about?"), `tabMore` ("Tell me more"), `tabQuiz` ("Quiz me"), `tabAddWord` ("Want to add **{word}** to your words?", 13c), the fixed `new_word` opener: `openerNewWord`, `openerNewWordYes`, `openerNewWordNo`, and the fixed praise line used when the model's numbers are wrong: `openerPraise` ("You learned **{count}** words so far, like **{first}** and **{second}** 🎉"), `openerPraiseTry` ("Try a sentence"). They are translated once per language like the others. The server writes these lines itself; the app only needs `tabAskWord` and `tabAskDeck` (its own question before the learner types, 13b).
