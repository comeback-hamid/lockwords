# Proposal: The app starts in your language (b20-language-guess)

Epic (docs/roadmap.md): **V2: a plan for your next 1,000 words**, the app-language part (stream F2, "Translations", and docs/product.md 7.6).

## Why

A Persian speaker whose phone is set to English sees an English app until they pick "Persian" on the second language page, and the four intro cards come before that, always in the phone's first language. Many Persian and Arabic speakers keep their phone in English. Hamid wants the app to speak the learner's language from the very first screen, to let the learner choose the app's language right after the level, and to make every translation good enough that a native speaker would not notice it is a translation.

Today's texts are already translated ahead of time into 24 languages (`npm run i18n:translate`, Claude Fable). But the model sees only one note per key prefix (about 110 notes for 445 keys), a 10-text glossary, and no second reader. Kai's fixed chat lines are still translated on demand on the server, the first time a learner needs a language. Nothing gives Hamid one readable table of every text.

## What Changes

- **A language guess at first start.** The app combines the phone's preferred languages (all of them, in order), the phone's region and its time zone. A clear guess picks the app's language before the first screen is drawn. No clear guess: English. Persian, Arabic, Urdu and Hebrew start right-aligned, with mirrored option rows, from the first frame.
- **New onboarding order:** Welcome → "What do you want to learn?" → "What is your mother tongue?" (our guess picked) → the four intro cards → level → **the new language choice** → the rest as today. Before: Welcome → intro cards → learn → speak → level.
- **A new page right after the level:** "Keep going in Persian?" with "Keep going in Persian" and "Switch to English". It names both languages, never "target language". The option picked at the start follows today's rule (own language for Brand new and Beginner, the learned language for the rest). The learner's pick is saved as the profile's `appLanguage` and wins over the rule. It replaces the note line under the levels ("From the next page on, the app is in …").
- **Translation quality, ahead of time only.** The translate script gets a "where it shows" note for every key, a description of every screen, the whole English app as context, texts sent screen by screen, a casual spoken tone, and a check by a second model: OpenAI `gpt-6.2-astra` writes, Claude Fable checks and fixes bad lines (Hamid, 2026-12-12). **Persian only in this change.** The other 23 languages keep today's texts until Hamid approves the Persian result.
- **Kai's fixed chat lines are made ahead of time too** (Persian now) and kept in the repo. The server never calls a model for a language that has its file.
- **One table of every text:** `docs/app-texts.csv` (key, where it shows, English, one column per language, Kai's lines included), made by a script and checked by a test, so it is never out of date.
- **A standing rule** for every agent: a change that adds, changes or removes even one text also translates it for the approved languages and makes the table again. The build adds it to `AGENTS.md` and `apps/mobile/CLAUDE.md` (exact lines in design.md).

Out of scope (other parallel changes): the minutes goal, tab renames, animations, level fit. Also out: full mirroring of every layout (Hamid, 2026-12-12: a later change; the build writes it in `docs/tech-debt.md`), new app languages, server-made content (meanings, plan texts, Kai's live replies), Android and web checks (V2 rule: iOS only).

## Capabilities

### New Capabilities
- `app-text/mobile`: the first-start language guess, how app texts are translated and reviewed ahead of time, the approved-languages gate, and the texts table. (The open change `v2-translations` adds other requirements under the same path; the names here do not clash with them.)

### Modified Capabilities
- `onboarding/mobile`: the new page order, the mother-tongue page picked from the guess, the intro cards after the language pages, and the language choice after the level.
- `kai/server`: Kai's fixed lines come from files made ahead of time; no model call for a language that has its file.

## Impact

- **Mobile:** `src/i18n/` (a new guess module next to `app-language.ts`; `languages.json` gets an `approved` flag), `src/platform/phone-language.ts` (all preferred languages, region, time zone), `src/app/_layout.tsx` (no change in order: `loadAppLanguage` already runs before the first screen), `src/app/onboarding/intro.tsx`, `learning.tsx`, `speaks.tsx`, `level.tsx`, a new `app-language.tsx` page, `src/onboarding/flow.ts`, `store.ts`, `languages.ts` (`phoneChoice`), `src/i18n/en.json` + `locales/fa.json`, `scripts/translate.mjs`, `scripts/i18n/*`, a new `scripts/i18n/csv.mjs`.
- **Server:** `src/kai/script.ts` reads `src/kai/script-texts/<code>.json` first. Old app versions keep working: the endpoint and its answer do not change.
- **Docs:** `docs/app-texts.csv` (new, generated; Hamid, 2026-12-12: the repo file is enough, no page in the app). A later item in `docs/tech-debt.md`: full right-to-left mirroring. Lines in `docs/product.md` 7.1 and 7.6, `docs/roadmap.md`, `AGENTS.md`, `apps/mobile/CLAUDE.md` change in the build PR (listed in design.md, not in this spec PR).
- **Packages:** none. The phone's languages, region and time zone are read with what the app already uses (`Settings` on iOS, `Intl`). No new dev build.
- **Cost:** one Persian run of about 480 texts with `gpt-6.2-astra` and a Claude Fable check: a few dollars (the script prints it). The build first checks that the OpenAI key has credit.

**Analytics events added:**
- `onboarding_language_guess` with `{ guess: <code>, from: 'phone' | 'region_and_time' | 'none' }`, once at first start.
- `onboarding_app_language_pick` with `{ pick: 'native' | 'target', suggested: 'native' | 'target' }`, on Continue of the new page.

**Figma frames touched** (V3 file r8NCAP58oDg6gIE0vaaFjl):
- O0a Welcome: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-5589
- Intro 1–4: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-5749 (order only)
- O1 I'm learning: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-10232
- O1c, O3: the V3 language and level frames (docs/screens.md); the build adds one new frame "O3b App language" next to O3.

**Easy mode and other languages:** no Easy mode change. Persian gets the new texts and the new pipeline now. The 23 other languages keep their current texts; new keys in them are still filled by today's pipeline, so no screen shows English holes. After Hamid approves Persian, all of them are made again with the new pipeline (a later step, in tasks.md).
