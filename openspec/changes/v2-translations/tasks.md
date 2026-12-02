## 1. Script and check
- [ ] 1.1 `scripts/i18n/check.ts`: the rules for one language file (keys, slots, plural forms, brand names, short labels, made from today's English).
- [ ] 1.2 `scripts/translate.mjs`: one language per call, only missing or changed keys, notes on where a text is shown, `--check`, `--all`.
- [ ] 1.3 `__tests__/i18n-languages.test.ts`: the check's own rules, and all 20 files pass it.
- [ ] 1.4 Run it for the 20 languages; commit the files; the cost in the PR.

## 2. App
- [ ] 2.1 `src/i18n/plural.ts`: the plural rule of each language (no `Intl` needed on the phone).
- [ ] 2.2 `src/i18n/app-language.ts`: the choice, kept on the phone, applied in onboarding and from the profile.
- [ ] 2.3 Profile → App language applies at once.
- [ ] 2.4 `src/components/app-text.tsx`: right-aligned text and the script's font; screens import `Text` from it; a lint rule keeps it so.
- [ ] 2.5 One look on the simulator: Spanish beginner, Persian beginner, the Profile switch.

## 3. Docs
- [ ] 3.1 `apps/mobile/CLAUDE.md`, `docs/roadmap.md`, `docs/tech-debt.md` (full right-to-left layout).
- [ ] 3.2 The Persian list for Hamid: `~/research/lockscreen-words/v2-templates/app-text-fa.md`.
