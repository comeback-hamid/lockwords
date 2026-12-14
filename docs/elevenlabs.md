# ElevenLabs word sounds: how to switch them on

Hamid, 2026-12-14: "after I provide ElevenLabs, it's better to use ElevenLabs". The server is ready. It waits for one key.

## What happens
- **No key (now):** every word sound is made by OpenAI (`gpt-audio-1.5`, voice `marin`). The model writes down what it said, and a sound that is not the word is thrown away.
- **With the key:** every word sound of every language is made by ElevenLabs (`eleven_v4`, its newest model, 90+ languages, Persian too). The language code goes with the word. If ElevenLabs fails (quota, outage), OpenAI makes that word's sound, so no word stays silent.
- The app never uses the phone's own voice. A word with no sound yet is made the moment its speaker is tapped (`POST /v1/voices/word`).
- Settings (all optional except the key): `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` (the voice), `ELEVENLABS_MODEL` (default `eleven_v4`), `ELEVENLABS_LANGUAGES` (default `all`; a list like `ar,fa` keeps the rest on OpenAI).

## The voice now: Theo, slow and clear (Hamid, 2026-12-14)
- **Voice:** "Theo Teacher – Clear & Trustworthy" (`TIKjTeWOFujJEvXK1qIU`), the server's built-in default. It is already in the account's "My voices" (added from the Voice Library; its owner gives 730 days' notice before it goes). `ELEVENLABS_VOICE_ID` still picks another one.
- **Model:** `eleven_v4` with `language_code`. It ignores `voice_settings.speed`. `eleven_multilingual_v2` honors speed but has no Persian (400 `unsupported_language`), so it is out.
- **Speed:** every sound is stretched afterwards to **0.65** of its speed, pitch kept (ffmpeg `atempo=0.65`, `src/voice/tempo.ts`). The OpenAI backup's sounds too, so both sound alike. `WORD_SOUND_TEMPO` changes it (1 = as made). The server image has ffmpeg; a Mac without it logs `ffmpeg not found` once and keeps sounds at normal speed.
- **At most 3 calls at once** (`ELEVENLABS_AT_ONCE`, the Starter plan's limit). A busy answer (429 or 5xx) is tried again after about 1 s and 3 s.
- **When it fails, the log says why:** `elevenlabs <time> <model> <voice> answered <status> <ElevenLabs code>: <its message> (try N)`, and the `ai failure word_sound …` line ends with `status <code> <ElevenLabs code>` (before: only `Error`, as in the 29 failures at 19:56 UTC on 2026-12-14, most likely too many calls at once). Never the key, never the word.
- **Old sounds:** `npm run voices:remake -w @lockwords/server` counts them and the characters it would cost (dry run). `-- --run` makes them all again; ask Hamid first. Run it in the server's console (`apps/server/CLAUDE.md`).

## 1. Make the key (Hamid)
1. Sign in at elevenlabs.io. A paid plan is needed: free accounts cannot use Voice Library voices through the API.
2. Profile → API keys → Create. Allow only "Text to Speech". Copy the key.

## 2. Pick the voice (Hamid)
ElevenLabs retires its old default voices (like "George", the server's built-in default) on **2026-12-31**. So pick one now:
1. Voice Library → filter **Infinity** voices (the ∞ mark) and the **multilingual** label. Pick one calm, clear voice. Listen in Arabic, Spanish and one more language you know.
2. Add it to "My voices" and copy its **voice id** (or read it from `GET https://api.elevenlabs.io/v1/voices`).

## 3. Give both to the server
The cloud server is set by the deploy, so set them in GitHub, not by hand in DigitalOcean (a deploy would remove a value set only there):
1. GitHub → `comeback-hamid/lockwords` → Settings → Secrets and variables → Actions.
2. **Secrets** → New repository secret: `ELEVENLABS_API_KEY` = the key.
3. **Variables** → New repository variable: `ELEVENLABS_VOICE_ID` = the voice id.
4. Run the deploy again (Actions → Deploy → Run workflow, or merge anything to `main`). The workflow puts both into the DigitalOcean app spec (`.do/app.yaml`, the `elevenlabs` lines). Without the secret it leaves them out, and nothing changes.
5. Check: DigitalOcean → the app → Settings → the `api` component → Environment variables shows `ELEVENLABS_API_KEY` (encrypted) and `ELEVENLABS_VOICE_ID`.

Local runs: the same names in `apps/server/.env` (never committed). The key also lives in `~/.config/lockwords/secrets.env`.

## 4. Make the old sounds again
New words get the new voice at once. Words that already have an OpenAI sound keep it until they are made again. The script forgets the kept sounds of a language; each card then gets its new sound from the backfill, or the moment its speaker is tapped. A new sound has a new address, so no phone plays its old copy.

Run it from your Mac against the cloud database (its CA file in `NODE_EXTRA_CA_CERTS`, see `.do/with-db-ca.sh`), **only after step 3 is deployed**, or OpenAI makes them again:

```bash
cd apps/server
DATABASE_URL=… npx tsx scripts/voice-backfill.ts --languages                 # kept sounds per language
DATABASE_URL=… npx tsx scripts/voice-backfill.ts --redo ar --dry-run         # what would be made again, changes nothing
DATABASE_URL=… npx tsx scripts/voice-backfill.ts --redo ar --run --limit 20  # forget Arabic's sounds, queue 20 decks
DATABASE_URL=… npx tsx scripts/voice-backfill.ts --run --limit 50            # queue more decks until none is left
```

One language at a time is safest (start with the one that sounded worst). `--redo all` does every language at once. Each word costs one ElevenLabs call (about 10 to 20 characters of the plan's quota).

## Go back to OpenAI
Delete the GitHub secret and run the deploy. Sounds made by ElevenLabs stay; new ones come from OpenAI.
