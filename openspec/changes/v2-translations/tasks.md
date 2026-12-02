## 1. Script and check
- [x] 1.1 `scripts/i18n/check.ts`: the rules for one language file (keys, slots, plural forms, brand names, short labels, made from today's English).
- [x] 1.2 `scripts/translate.mjs`: one language per call, only missing or changed keys, notes on where a text is shown, `--check`, `--all`.
- [x] 1.3 `__tests__/i18n-languages.test.ts`: the check's own rules, and all 20 files pass it.
- [x] 1.4 Run it for the 20 languages; commit the files; the cost in the PR.

## 2. App
- [x] 2.1 `src/i18n/plural.ts`: the plural rule of each language (no `Intl` needed on the phone).
- [x] 2.2 `src/i18n/app-language.ts`: the choice, kept on the phone, applied in onboarding and from the profile.
- [x] 2.3 Profile → App language applies at once.
- [x] 2.4 `src/components/app-text.tsx`: right-aligned text and the script's font; screens import `Text` from it; a lint rule keeps it so.
- [ ] 2.5 One look on the simulator: Spanish beginner, Persian beginner, the Profile switch.

## 3. Docs
- [x] 3.1 `apps/mobile/CLAUDE.md`, `docs/roadmap.md`, `docs/tech-debt.md` (full right-to-left layout).
- [x] 3.2 The Persian list for Hamid: `~/research/lockscreen-words/v2-templates/app-text-fa.md`.
- Not done: translating a language outside the 20 on first need. It needs a server route and a place to keep the result; a later step. Until then such a learner sees English.
- Not done: the four intro cards in the learner's language. They are shown before the language question, so only the phone's own language is known there. English for everyone now.
- Not done: the names of languages on the onboarding list and inside sentences ("Learning English · speaks Spanish"). The names come from the server in English. Profile → App language shows each language in its own letters.
- Not done: full right-to-left layout (rows, icons, swipe directions). `docs/tech-debt.md`, later by Hamid's choice.
- Not done: the widget's own texts and the web-only parts (V2 is iOS only for now).
