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
`name`, `occupation` (job or field of study), `targetDate?` (ISO date), `targetNote?` (what they want to be by then), `firstWords?` (what they want to learn first).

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
`POST /v1/plan` → `202 PlanStatus`. The server picks the template for the learner's level and goal, tailors it with what the chat learned, and prepares the first deck.

`GET /v1/plan/status` → `PlanStatus`
```json
{ "state": "making | ready | failed",
  "steps": [ { "key": "pick | tailor | check | first_deck | pictures", "done": true } ] }
```
The app shows the steps in the "Making your plan" box and polls every second.

### Read it
`GET /v1/plan` → `Plan`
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
  "titleTranslation?": "Tu entrevista de trabajo",
  "kind": "plan | own | random",
  "wordCount": 20,
  "state": "skeleton | preparing | ready",
  "pictureUrl?": "/pictures/<id>",
  "stages": [3, 3, 2, 1, 0],
  "started": true
}
```
- `stages` has one number per word (0 = new, 1 to 5), for the chain of green squares.
- `state = ready` means every card has its meaning, picture and quick checks. Only the **next two decks** after the one in use are kept ready. The rest are `skeleton`.
- `learnedWords` counts every word swiped Got it or Hard at least once. "Too easy" words do not count.
- `kind = random` decks ("Random words · December") come first in the list. An `own` deck goes right after the deck in use.

### Change it
- `PUT /v1/plan/order` `{ "deckIds": ["…"] }` → `Plan`. Only decks that are not started can move.
- `DELETE /v1/plan/decks/{id}` → `Plan`.
- Kai's plan changes (stream H) use the chat routes; they only touch `skeleton` decks.

## 4. A deck page
`GET /v1/decks/{id}` → V1 `Deck` plus `state` and, per word, `cardReady: boolean`.
- `state = ready`: tapping a word opens its card. `GET /v1/cards/{id}` → the card back: `word`, `translation`, `meaning?`, `example`, `exampleTranslation`, `pictureUrl?`, `voiceUrl?`, `stage`.
- `state = skeleton`: words only (`word`, no translation needed). No card opens.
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
The chat uses the existing turn routes. New in a Kai message:
- `options?: string[]`: tap answers. The server sends them only when most people would pick one (2 or 3). Open questions ("What do you do?") have none.
- `planBox?: { "deckCount": 40, "words": 1000, "wordsPerDay": 10, "sentence": "…", "firstDeck": PlanDeck }`: the last message of the onboarding chat. After it the app shows no text box, only "Show the plan" and "Let's practice your first deck".

## 9. App text (F1, F2)
No route. The texts are files in the app: `apps/mobile/src/i18n/en.json` and one file per language. Keys are stable; English is the source.
