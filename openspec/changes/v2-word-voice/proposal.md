## Why
Every word card has a speaker. Today the phone's own voice says the word, and Hamid finds the quality too low (2026-12-02). V2 says: the word's sound is made once on the server with a good voice and kept; the phone's voice is only the fallback (`docs/product.md` 7.7, `docs/v2/contract.md` 7).

## What Changes
- **Server:** the sound of a word or phrase is made once by OpenAI's audio model (`gpt-audio-1.5`, voice `marin`), kept in our database as a small MP3 and served at `/voices/<id>` with a one-year cache. One sound per language and text, shared by every learner with that word.
- **When:** in the background, never while the learner waits: a job after a deck's words are saved and after a single word is kept from the chat. `ensureVoice(cardId)` is the one function; stream B1's deck preparation calls it too.
- **A card carries `voiceUrl`** in the round and on the deck page. Left out until the file exists.
- **App:** the speaker plays the file when the card has `voiceUrl` and the file is loaded (it loads when the card shows). No file, a file that did not load, or a file that fails: the phone's own voice, exactly as before.
- **Older cards:** a script counts cards with no sound and queues them.

Out of scope: the sound of the example sentence; a choice of voice; sounds on the lock screen widget; Android and the web (V2 is iOS only for now; the code is shared and should work there).

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `review/server`: new: a word's sound.
- `review/mobile`: changed: the speaker plays the kept sound, with the phone's voice as the fallback.

## Impact
- Server: new `src/voice/` (speech client, the run, the job, the store, the route), table `word_voices`, column `cards.voice_id` (one add-only migration), `GET /voices/{id}`, `voiceUrl` on `ReviewCard` and `Card`; `OPENAI_SPEECH_MODEL` (optional). Cost: about $0.0016 a word (about $1.60 per 1,000 words), once per word and language.
- App: `src/review/speak.ts` (plays with `expo-audio`, already in the app: **no new native package, no new dev build**), two lines in `flashcard.tsx`.
- Figma: nothing. The speaker looks the same.
