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
`name`, `occupation` (job or field of study), `targetDate?` (ISO date, `2027-01-20`), `targetNote?` (what they want to be by then), `firstWords?` (what they want to learn first).
- Only the fields that are sent are saved; a field left out keeps its value. Free text is at most 300 characters. The V1 field `chatLanguage` is still taken.
- `PUT /v1/profile` answers with the profile and its V2 fields: `exam` (null unless `goal = exam`), `wordsPerDay` (10 when not sent), `appLanguage` (null when not sent). Saving the profile again keeps the chat answers.
- **Built by B1** (the fields, the two routes). Stream E only sends them.

## 2. Templates (stream A makes them, B1 reads them)
One JSON file per journey in `apps/server/templates/`. A template is a **skeleton**: names and word lists only. No meanings, no pictures, no quick checks.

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
  "judged": { "by": ["claude-…", "gpt-…"], "score": 0, "notes": "short" }
}
```
- About 40 decks, about 1,000 items in total. A deck has 20 to 30 items (10 to 15 for A0 to A1). The total does not need to be exactly 1,000.
- Every deck has **5 spares**: harder items for the same situation. They replace "Too easy" words.
- The word rules are in `docs/vocab-engine.md`. The focus is **practical language**: phrases, phrasal verbs, collocations and useful expressions, not rare words. A0 gets no idioms.

The first 9 templates: `en-a0-a1`, `en-a1-a2`, `en-a2-b1`, `en-b1-b2`, `en-b2-c1`, `en-c1-c2` (focus general), `en-b1-b2-work`, `en-b2-c1-work`, `en-b1-b2-ielts`.

## 3. The plan
### Make it (end of the onboarding chat)
`POST /v1/plan` (no body) → `202 PlanStatus`. The server picks the template for the learner's level and goal, tailors it with what the chat learned, and prepares the first deck. Send it **after** `PUT /v1/profile/chat`.
- `409 { "error": "no_profile" }` when the profile is not saved yet.
- Asking again while a plan is being made or is ready makes nothing new and answers with the same status. After `failed`, asking again tries again (the saved decks are kept).

`GET /v1/plan/status` → `PlanStatus`
```json
{ "state": "making | ready | failed",
  "steps": [ { "key": "pick | tailor | check | first_deck | pictures", "done": true } ] }
```
The app shows the steps in the "Making your plan" box and polls every second.
- `steps` always has the five keys, in this order. `404 { "error": "no_plan" }` before the first `POST /v1/plan`.
- `ready` comes when the first deck has its words and pictures (about a minute with the real models). The next two decks are prepared after that, in the background: read their `state` from `GET /v1/plan`.

### Read it
`GET /v1/plan` → `Plan` (`404 { "error": "no_plan" }` before the first `POST /v1/plan`; while the plan is being made `decks` can be empty)
```json
{
  "goalWords": 1000,
  "learnedWords": 360,
  "sentence": "Ready for your interview on 20 January.",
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
  "pictureUrl?": "https://<server>/pictures/<id>",  // a full address; left out when the deck has no picture yet
  "stages": [3, 3, 2, 1, 0],
  "started": true
}
```
- `stages` has one number per word (0 = new, 1 to 5), for the chain of green squares. `wordCount` and `stages` leave out "Too easy" words.
- `position` is the place in this list, from 0, single-word decks included. `deckCount` is the length of the list. `goalWords` is always 1000.
- `started` is true once one word of the deck was swiped.
- `state = ready` means every card has its meaning, picture and quick checks. Only the deck in use and the **next two decks** after it are kept ready. The rest are `skeleton`. `preparing` = a job is making the cards now (about a minute). A deck whose picture or quick-check call failed is still `ready`: some cards then have no picture or no check.
- **The deck in use** is the first deck in the plan's order that still has a new word (stage 0).
- `learnedWords` counts every word swiped Got it or Hard at least once. "Too easy" words do not count.
- `kind = random` decks ("Random words · December", then "Random words · December 2") come first in the list, oldest first. An `own` deck goes right after the deck in use (it gets its place the first time the plan is read after it was made).

### Change it
- `PUT /v1/plan/order` `{ "deckIds": ["…"] }` → `Plan`. Only decks that are not started can move. `deckIds` names **every `plan` and `own` deck once**, in the new order, and **no `random` deck** (they always come first). Anything else → `400 { "error": "bad_request" }`. A started deck that would change its place → `409 { "error": "deck_started" }`.
- `DELETE /v1/plan/decks/{id}` → `Plan`. `404 { "error": "not_found" }` for an unknown deck. Any deck of the list can be removed.
- After both, the server prepares what is now among the next two decks.
- Kai's plan changes (stream H) use the chat routes; they only touch `skeleton` decks.

## 4. A deck page
`GET /v1/decks/{id}` → V1 `Deck` plus `state` and, per word, `cardReady: boolean`.
- `state = ready`: tapping a word opens its card. `GET /v1/cards/{id}` → the card back: `id`, `word`, `translation`, `meaning?`, `example`, `exampleTranslation`, `pictureUrl?`, `voiceUrl?`, `stage`. `pictureUrl` is a full address (in the V1 `Deck` the same picture is `imageUrl` on each card).
- `state = skeleton` or `preparing`: words only (`word`; `translation` and `example` are empty strings). No card opens: `GET /v1/cards/{id}` → `409 { "error": "card_not_ready" }`.
- A single-word deck's `title` is its month name here too ("Random words · December"). Kai's chat still says "Random Words 1" until stream H changes the chat.
- The V1 route `GET /v1/plan` (three deck ideas) moved to `GET /v1/word-plan`. The app never called it.
- `DELETE /v1/cards/{id}` works in both states.

## 5. Review
`GET /v1/review/home` → `{ "newCount": 10, "dueCount": 4, "fromDeckTitle?": "Your job interview", "widgetCardOpen": true }`

`GET /v1/review` → `Round`
```json
{ "items": [ RoundItem ], "canLearnMore": false }
```
`RoundItem` is one of:
```json
{ "kind": "card", "card": ReviewCard }
{ "kind": "check", "check": QuickCheck }
```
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
- `gap`: 2 options, no picture, the word is not shown. `meaning`: 3 options; in the learner's language up to B1, in the learned language from B2.
- A round holds the words due today, then today's new words (`wordsPerDay`). At most 1 quick check in every 5 items, only for a word the learner marked Got it the last time. The onboarding round has exactly 2.

`POST /v1/cards/{id}/swipe` `{ "direction": "hard | got_it | too_easy" }` → `SwipeResult`
- `too_easy`: the word leaves the deck. `SwipeResult.replacement?` is the spare word that took its place (a `ReviewCard`, new, shown later in the plan order, not in this round).
- V1 names `easy` and `known` are accepted until the app streams are merged.

`POST /v1/checks/{id}/answer` `{ "choice": 0 }` or `{ "choice": null }` (null = skipped) → `{ "correct?": true, "stage": 3 }`
- Right: the word goes up one stage. Wrong: the same as Hard. Skipped: nothing changes, and the word comes back as a normal card.

`POST /v1/review/more` `{ "count": 5 }` → `Round` with 5 more new words. `POST /v1/review/undo` stays as in V1 and also takes back a quick-check answer.

`POST /v1/widget-card/close` → 204. The widget setup card on Review home stays closed.

## 6. Profile
`GET /v1/memory` →
```json
{ "byStage": [40, 62, 48, 41, 29, 140], "new": 40, "learning": 180, "mastered": 140, "gapsInDays": [1, 3, 7, 14, 30] }
```
`byStage[0]` is new, `byStage[5]` is mastered. The rest of Profile comes from `GET /v1/me` and the profile.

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
  "answers": { "occupation?": "Product designer", "targetDate?": "2027-01-20", "targetNote?": "…", "firstWords?": "…" } }
```
- The app sends the questions and answers so far (none for the first question; a Kai turn is Kai's lines joined by a space). The server keeps nothing: one call is one model call to the strongest model.
- `lines`: 1 to 3 short lines in the language being learned; the last one is the question. `translation` is the same line in the learner's own language (left out when it would be the same).
- `options`: only when most people would pick one, 2 to 4 of them. Open questions have none.
- `done: true` after 2 to 4 answered questions (never more than 4): `lines` is then a short closing line or empty, and `answers` is what Kai read. `answers` is filled on every turn with what is known so far. `targetDate` and `targetNote` come only for the goals exam, travel, move abroad and work.
- `409 { "error": "no_profile" }` before `PUT /v1/profile`. `502 { "error": "kai_unavailable" }` when the model fails twice: the app then asks its two built-in questions.
- **Order in the app:** `PUT /v1/profile` → the name: `PUT /v1/profile/chat { name }` → the turns → `PUT /v1/profile/chat` with `answers` → `POST /v1/plan` → `GET /v1/plan/status` every second → `GET /v1/plan`.
- **The plan box** ("Your plan is ready") is drawn by the app from `GET /v1/plan`: `deckCount`, `goalWords`, `wordsPerDay`, `sentence` and the first deck with `kind = plan`. After it the app shows no text box, only "Show the plan" and "Let's practice your first deck".
- Kai's fixed lines (hello, the name, "making your plan", "plan ready", "plan failed", the two built-in questions) are keys of `GET /v1/kai/script`, translated once per language and kept.

## 9. App text (F1, F2)
No route. The texts are files in the app: `apps/mobile/src/i18n/en.json` and one file per language. Keys are stable; English is the source.
