# apps/server

Node 22 + TypeScript strict. Hono (HTTP), Drizzle ORM (Postgres, migrations), Zod (validation), pg-boss (background jobs, same database), Vitest.

## Commands (run from this folder)
```bash
npm run dev                # local server on :8787, uses .env (copy .env.example)
npm test                   # unit tests: no database, no network
npm run test:integration   # real database lockwords_test (name must contain "test")
npm run typecheck
npm run lint
npm run db:generate        # new migration from src/db/schema.ts
npm run db:migrate
npm run openapi            # rewrite openapi.json after any route change (a test fails if you forget)
```
Whole local stack (Supabase login + migrations + this server): `npm run dev:up` from the repo root.
Local databases: `npm run db:setup` from the repo root creates `lockwords_dev` and `lockwords_test`.

## Layers
`routes/` (HTTP, Zod in/out) → `services/` (rules: SRS, limits, deck rules; pass `now` in, never read the clock inside) → `db/` (Drizzle tables + queries).
`llm/`: one client for every model call, one module per AI task (see `src/llm/README.md`).
`reference/lockwords-fn/`: old funnel code with working prompts. Port from it; do not import it.

## Rules
- The server owns SRS. The app never decides stages.
- Migrations are add-only. Drop or rename in a later deploy.
- AI keys live only here. Every model call has a timeout and a user message. A failed call saves nothing.
- Slow AI work is a pg-boss job, not a web request: see `src/decks/jobs.ts` (the job, and an inline runner for tests) and `src/decks/queued-jobs.ts` (the real queue). The row's own status tells the app how the job is doing.
- Word test, estimate and deck word choice follow `docs/vocab-engine.md` (scoring code in its section 1.5, deck bands in 2.1–2.2). Word test code: `src/onboarding/estimate.ts` (the engine's scoring, ported as is), `src/onboarding/word-test.ts` (pages, next page, scoring), `src/onboarding/vocab/*.json` (13 word files, CC BY-SA), `src/llm/word-pack.ts` (AI pack for a typed language). Deck words follow Part 2: `src/decks/band.ts` (band and texts) and `deckPrompt()` in `src/llm/make-deck.ts`. Run `npm run test:engine` (about 1 minute, also in CI) after any change there.
- The New words chat: `src/kai/chat.ts` (a turn: limits, what Kai knows, notes; `readChat` pages back with `before`), `src/llm/kai-chat.ts` (prompt, answer shape, fixture), `src/db/kai.ts`. A new thing Kai can do goes in its own file in `src/kai/abilities/` (word cards: `words.ts`; adding a word to a "Random Words N" deck: `src/decks/random-words.ts`). See "Kai, the agent" in `docs/architecture.md`.
- Decks in the New words chat (ideas, the ready event): `src/kai/abilities/decks.ts`, listed in `abilities/index.ts` (`abilities`, `abilityAnswer`). A deck's size is `decks.word_count` (10 to 30) and the word maker gets it as `DeckInput.wordCount`. A deck asked for from the word plan ("A deck about <topic>", topic in `deck_plans`) takes the plan's size: `plannedDeck` and `withPlanSize` there.
- Deck pictures: `src/llm/deck-pictures.ts` (the sheet prompt, the grid, the real image call and the stand-in), `src/decks/cut-sheet.ts` (cuts a sheet into cards), `src/decks/pictures.ts` (the run: draw, cut, save, never throws), `src/db/pictures.ts`, `src/routes/pictures.ts` (`GET /pictures/{id}`, no login). The job makes the words first (`makeDeckCards`), then the pictures (`makeDeck` in `src/decks/jobs.ts`). A store returns a picture as a path; the routes make it a full address (`imageUrl`, left out when there is none). Kai's lines about pictures: the `deck_ready` event carries `pictures`, and the `deck_pictures` event says they are done (`src/kai/abilities/decks.ts`).
- Pictures for single words ("Random Words N"): `src/decks/word-pictures.ts` (the job, an inline runner for tests, the two queues). The add-word route starts it with the new card's id and never waits; one word = one small image (`SINGLE` and `singlePrompt` in `src/llm/deck-pictures.ts`, `cutSingle` in `src/decks/cut-sheet.ts`). It does not touch the deck's `pictures_status` (that would start the app's "drawing the pictures" wait). Older words with no picture: `npx tsx scripts/word-pictures-backfill.ts` (counts; `--run --limit N` queues one job per deck).
- Word sounds (V2, stream G): `src/voice/`. `speech.ts` is the model call (OpenAI `gpt-audio-1.5` through Chat Completions, voice `marin`, MP3; the model's own transcript must be the word, or the sound is thrown away; `OPENAI_SPEECH_MODEL` picks another model). `voices.ts` is the run: `ensureVoice(deps, cardId)` and `ensureDeckVoices(deps, deckId)` (never throw, one more try, safe to run twice). `jobs.ts` is the queue `word-voice` and the inline runner for tests; `store.ts` the table `word_voices` (one sound per language and text, shared by all learners) and `cards.voice_id`; `routes.ts` is `GET /voices/{id}` (no login, like pictures). Started where cards are saved: `makeDeck` / `inlineDeckJobs` (`deps.voiceJobs`) and the add-word route. A card's `voiceUrl` is sent like `imageUrl`: a path from the store, a full address from the route, left out when there is none. No `OPENAI_API_KEY` = no sounds. Older cards: `npx tsx scripts/voice-backfill.ts` (counts; `--run --limit N` queues decks). Do not use the Speech API (`/v1/audio/speech`): OpenAI switches its models off on 2027-01-06.
- A deck is always in the language being learned: title, reason, words and examples. The learner's own language is only the translation (`titleTranslation`, `translation`, `exampleTranslation`). Tests: `test/unit/deck-language.test.ts`.
- Removing a word or a deck sets `removed_at` (cards, decks); nothing is deleted. Every query that reads cards or decks filters `removed_at is null`. A removed row answers `404`. Random Words numbers count removed decks too, so a title is never used twice.
- Kai's own answer in the onboarding chat (`POST /v1/kai/reply`, `src/llm/kai-reply.ts`): written in the chat's language (`chat: 'target'` = the learned language, left out = the learner's own). With `target` the answer has `translations`, one per line.
- Voice to text: `POST /v1/transcribe` (`src/routes/transcribe.ts`, `src/llm/transcribe.ts`): base64 audio in, text out, OpenAI `gpt-transcribe` with `OPENAI_API_KEY` (the learner's two languages go in as `languages[]`; `transcribeFor` tries once more in their own language when the model heard a third one), a fixed sentence without the key. The sound is never saved.
- Use it speaks the chat's language: `POST /v1/cards/{id}/use-it` and `/ask` take the learner's `chatLanguage` from the profile (`spokenBy` in `src/routes/review.ts`); with `target` the model also gives `translations`, one per line. Kai's fixed Use it lines are keys of `src/kai/script.ts` (`useIt…`, `replyExample`, `replySkip`, `replyNext`); `GET /v1/kai/use-it-script` gives them ready to show. A new key makes every kept script be translated again once.
- The widget plan: `src/widget/plan.ts` (pure: 30-minute slots from 07:00 to 23:00, 5 looks per hard word, turns in a group of 6, laps), `src/routes/widget.ts` (`GET /v1/widget/plan`; each slot also has the card's `example` and, when it has a picture, `imageUrl`, for the home screen widgets), `src/db/widget.ts` (table `widget_plans`: the slots handed out and the looks). Looks are counted by time on the next call and never touch `cards`. A Hard swipe sets that word's looks to 0 (`src/routes/review.ts`). `GET /v1/review?first=<id>` puts that card first; not due today = `lookOnly`.
- **The V2 plan** (`docs/v2/contract.md` 3 and 4): `src/plan/` and `src/db/plan.ts`. A learner's plan is a row in `plans` (status, steps, sentence) and its decks are rows of `decks` with a `position`; a plan deck has `plan_state` (`skeleton` → `preparing` → `ready`) and keeps `status = 'proposed'` until it is ready, so V1 readers (the round, the lists) skip it. A skeleton card has only its word (`translation = ''`).
  - Making it: `make.ts` (pick → tailor → check → first deck → pictures, each step saved), `template.ts` (the template file shape, `levelCode`, `templateIds`; files in `apps/server/templates/<id>.json`), `src/llm/tailor-plan.ts` (one strong call says what to change, `applyTailoring` applies it; `skeleton` makes a plan for a language with no template), `check.ts` (duplicates, level rules, sizes). A failed tailoring never fails the plan: the template is used as it is.
  - Preparing a deck: `prepare.ts`. `card-content.ts` is **the one place that makes a card's content** (translation, example, meaning, picture idea); `src/llm/quick-checks.ts` makes two checks per card (`buildChecks` puts the card's own translation in as the right option). Then the word sounds are started (`voices`, stream G; the deck never waits) and the picture sheet is drawn (`decks/pictures.ts`). Nothing is saved from a failed try.
  - "Only the deck in use and the next two are ready": `order.ts` (`deckInUse`, `toPrepare`, the list order, the month names of single-word decks) and `jobs.ts` (`keepPrepared`: claims a deck, then a pg-boss job; an inline runner for tests). It is called after a plan is made, a swipe (`routes/review.ts`), a new order, a removed deck and every `GET /v1/plan`.
  - Routes: `routes.ts`. Try it against the real models: `npx tsx scripts/plan-try.ts [template | other]` (prints every call with its time and tokens).
- Tests never call a real model. One fixture replaces Langfuse and the model.
- Each user reads only their own rows. Keep Speak text, never audio.
- The server checks the Supabase token (`src/auth.ts`) on every `/v1/*` route. No other Supabase parts. Never log a token.
- New routes use `@hono/zod-openapi` (`createRoute`) so they land in `openapi.json`. Tests sign their own tokens: `test/helpers/tokens.ts`.
- One route is not in `openapi.json` on purpose: `POST /dev/fixture-picture-ms` (`src/routes/dev-pictures.ts`). It sets how long the stand-in picture sheet takes, for the Maestro flows in `e2e/slow-pictures.txt`. `src/index.ts` mounts it only with the stand-in sheet maker: never in production, never with `OPENAI_API_KEY`.
- `GET /health` must stay fast: the deploy rolls back if it fails for 60 s.
