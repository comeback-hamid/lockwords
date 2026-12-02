## 1. Server
- [x] 1.1 Tests first: `test/unit/voice.test.ts` (the real call's request and transcript check with a fake fetch, one sound per word, a retry, a failure saves nothing, the job, the route), `test/integration/voice.test.ts` (a new deck's cards get `voiceUrl`; shared sound; the file is served).
- [x] 1.2 `src/voice/`: `speech.ts` (the model call), `voices.ts` (`ensureVoice`, `ensureDeckVoices`), `jobs.ts` (inline runner and queue), `store.ts`, `routes.ts`.
- [x] 1.3 Table `word_voices`, column `cards.voice_id`, migration; `voiceUrl` in the round and on the deck page; wiring in `app.ts`, `index.ts`, the deck job and the add-word route; `npm run openapi`.
- [x] 1.4 `scripts/voice-backfill.ts` for cards made before this change.

## 2. App
- [x] 2.1 Tests first: `__tests__/speak.test.ts` (plays the loaded file, falls back with no file / not loaded / a failed file, loads once, a second tap starts again).
- [x] 2.2 `src/review/speak.ts`; `flashcard.tsx` passes `card.voiceUrl`; `npm run api:gen`.

## 3. Check and docs
- [x] 3.1 One real call by hand; on the simulator: a card plays its file, a card without one uses the phone's voice.
- [x] 3.2 `docs/roadmap.md`, `docs/v2/contract.md` 7, `apps/server/CLAUDE.md`, `apps/mobile/CLAUDE.md`.

## Notes
- Checked on the simulator (2026-12-02, iPhone 17 simulator, local server with the real audio model): a new deck of 10 Spanish words had 10 sounds a few seconds after its words; a tap on the speaker played the card's file (1.3 s, from its start, again on a second tap); with the file removed on the server the phone's own voice said the word.
- Not done: heard by a person. An agent cannot hear. The model's own transcript and a second model (speech to text) both gave back the right word for 8 test words in 5 languages.
- Not done: the ring switch on a real iPhone (a simulator has none). The audio mode asks for sound in silent mode; Hamid checks it on the integrated build.
- Not done: Android and the web (V2 is iOS only for now).
