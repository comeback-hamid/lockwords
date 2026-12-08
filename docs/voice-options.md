# Word sounds: which voice for which language

Hamid, 2026-12-07: "Arabic pronunciation is poor." Today every word sound comes from OpenAI's `gpt-audio-1.5` (voice `marin`), made once and kept (`apps/server/src/voice/`). OpenAI's voices are built for English first; for Arabic they often sound foreign and drop or guess the short vowels.

## The options

| Option | Arabic | Cost for one word (about) | What we need | Notes |
|---|---|---|---|---|
| **OpenAI `gpt-audio-1.5`** (now) | Weak: an English-sounding voice, guessed vowels | $0.0016 | nothing (key is set) | Good for English, Spanish, German. One voice for all languages. |
| **ElevenLabs `eleven_multilingual_v2`** | Good: native-sounding Modern Standard Arabic; also `eleven_v3` (70+ languages, more expressive) | Starter plan $5 a month = 30,000 characters ≈ 3,000 to 5,000 words | `ELEVENLABS_API_KEY` | **Built tonight, off until the key is set.** Hamid already has an ElevenLabs Starter account (used for the Dars video). |
| **Google Cloud TTS, Chirp 3 HD** (`ar-XA` voices) | Good, natural; Modern Standard Arabic | about $30 per 1 million characters ≈ $0.0003 a word | a Google Cloud project with billing, a service key | Cheapest at scale. More setup (service account). |
| **Azure Neural TTS** (`ar-SA-HamedNeural`, `ar-SA-ZariyahNeural`, `ar-EG-…`) | Good; Azure improved Arabic vowels (diacritics) in Dec 2024 | about $16 per 1 million characters ≈ $0.0002 a word | an Azure account and a Speech key | Has Saudi and Egyptian voices. More setup. |

## What I recommend
1. **Now: ElevenLabs for Arabic** (the switch is built). It needs one key and no new account, and a word is made once and kept, so the cost is tiny: all 1,000 words of a plan are about 6,000 characters.
2. **Later, if many learners learn Arabic or Persian:** try Google Chirp 3 HD or Azure on the same 50 words and let Hamid listen. Both are cheaper at scale.
3. Persian: `eleven_multilingual_v2` does not list Persian. `eleven_v3` has more languages; check its list first. To try it, set `ELEVENLABS_LANGUAGES=ar,fa` and `ELEVENLABS_MODEL=eleven_v3` and listen before keeping it.

## How to turn it on
1. Make an API key at elevenlabs.io → Developers → API Keys (text to speech only is enough).
2. Put it in GitHub: repo `comeback-hamid/lockwords` → Settings → Secrets and variables → Actions → New secret `ELEVENLABS_API_KEY`. The deploy puts it on the live server (a key set only in the DigitalOcean console is wiped by the next deploy).
3. Also in `~/.config/lockwords/secrets.env` as `ELEVENLABS_API_KEY=…` for local tries.
4. After the next deploy, new Arabic words get the ElevenLabs voice. To make the **old** Arabic sounds again: `DATABASE_URL=… npx tsx scripts/voice-backfill.ts --redo ar` (counts only), then add `--run`.

Prices are from the providers' pages and may change; check before a big run.
