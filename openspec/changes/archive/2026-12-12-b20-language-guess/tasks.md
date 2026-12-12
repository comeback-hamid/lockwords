# Tasks: b20-language-guess

Two parts, two PRs into `v2`: the server part first (group 1), then the app (groups 2 to 4). Hamid answered the questions on 2026-12-12 (design.md, "Hamid decided").

## 1. Server: Kai's fixed lines from files

- [x] 1.1 Tests first: `scriptReader` answers Persian (`Persian`, `فارسی`, `fa`) from `src/kai/script-texts/fa.json` with no translator call and an empty store; a language with no file still calls the translator once and keeps it; every file in `script-texts/` keeps each key's place holders and `**bold**` count. Run them, see them fail.
- [x] 1.2 `npm run kai:script:en -w @lockwords/server` writes the English script (`ENGLISH_SCRIPT`) to `src/kai/script-texts/en.json` for the translate script; a test fails when that file is behind the code. Verify: the test passes after the run.
- [x] 1.3 `scriptReader` reads the language's file first (by `languageCode`), then today's path. Verify: 1.1 green, `npm test -w @lockwords/server`, typecheck, lint.
- [x] 1.4 `GET /v1/kai/script?native=Persian&learning=English` on the local server (no AI keys) answers the Persian file. Verify: the request and answer pasted in the PR (server-only rule).

## 2. Mobile: the guess and the new onboarding order

Built 2026-12-12 (#362). Decided while building: an English-only phone counts as a phone signal for English (so it still picks English on the mother-tongue page, as before b20); the intro cards are their own route `/onboarding/cards` (the welcome screen stays `/onboarding/intro`); a new level drops the old choice, so the page asks again with that level's suggestion; the old note key `onboarding.level.switchNote` is deleted.


- [x] 2.1 Tests first: `guessLanguage()` for every scenario of "Language guess at first start" (Persian phone, English phone in Iran, signals disagree, Arabic second, Swahili, nothing); `phoneSignals()` reads all `AppleLanguages`, the region from `AppleLocale` and the time zone; `phoneChoice()` picks the guess, Other + "Urdu", nothing for an English fallback. Run them, see them fail.
- [x] 2.2 Build `src/i18n/guess.ts`, `src/i18n/countries.json` and the time zone table; `loadAppLanguage()` uses the guess on a fresh install; `track('onboarding_language_guess')` once. Verify: 2.1 green.
- [x] 2.3 Tests first: the order (welcome → learning → speaks → intro cards → level), back from learning opens welcome, step numbers unchanged, an unfinished learner starts again at welcome. Run them, see them fail. Then move the cards (`intro.tsx`, `learning.tsx`, `speaks.tsx`, `flow.ts`). Verify: green.
- [x] 2.4 Tests first: the new page (suggested option by level, Hamid's Persian lines, skipped when a language has no texts, choice kept on back, saved as `appLanguage` in `profileBody`, app stays in the own language until Continue, Kai's translation switch follows the choice). Run them, see them fail.
- [x] 2.5 Build `src/app/onboarding/app-language.tsx`, `store.ts` (`appLanguage`), `useOnboardingLanguage()`, `level.tsx` (note line and its key removed), the three new keys and the new mother-tongue title in `en.json`, `track('onboarding_app_language_pick')`, and the event in `docs/events.md`. Verify: 2.4 green, `npm test`, typecheck, lint in `apps/mobile`.
- [ ] 2.6 Add the frame "O3b App language" to the V3 Figma file next to O3 (Persian and English states) and its row in `docs/screens.md`. Verify: link in the PR.
  - Not done: the Figma frame "O3b App language" and its `docs/screens.md` row. Why: not attempted in the group 2 build session (app-only, quick check); it goes with the lead's integrated design check. The screen reuses the existing question-page parts (title, OptionBox with two rows, Continue), so its look follows O3.

## 3. Mobile: translation pipeline and the texts table

- [x] 3.1 Tests first: the texts check fails on a key with no note and on a pinned Persian text that changed; `approved` is read from `languages.json` (only `fa` true); the table script output for a small sample (byte order mark, quoting of commas, new lines and quotes, plural rows, Kai rows, empty cells); `__tests__/app-texts-csv.test.ts` compares `docs/app-texts.csv` with the script's output. Run them, see them fail.
- [x] 3.2 Write a "where it shows" note for every key and one paragraph per screen in `scripts/i18n/notes.json`; add `pinned` with Hamid's three Persian lines. Verify: `npm run i18n:check` has no missing-note problem.
- [x] 3.3 `translate.mjs`: for approved languages, requests by screen with the whole English file and the language's texts as context, the new casual-tone prompt, Persian's spoken `style`, `gpt-6.2-astra` as writer and Claude Fable as checker that fixes bad lines (fixed lines must pass `check.ts`), `review-<code>.md` with every fix; Kai's lines into `apps/server/src/kai/script-texts/<code>.json`; the credit check of 3.4a; not-approved languages unchanged; new flags `--redo-all` and `--dry`. Verify: 3.1 green, a dry run (`--dry`) prints the requests for `fa` with no model call.
- [x] 3.4a Check that the OpenAI key has credit before the run: the script's first step makes one tiny `gpt-6.2-astra` call (keys from `~/.config/ai-keys/keys.env` or `~/.config/lockwords/secrets.env`, never printed). With no key or no credit it stops and writes nothing. Then stop and tell Hamid; do not fall back to another model. Verify: a test with a fake 429 "insufficient_quota" answer shows the stop message and no file change.
- [x] 3.4 Run `npm run i18n:translate -- --redo-all fa` (Persian app texts and Kai's lines). Read the review report and the whole Persian file as a native reader would; fix what is wrong. Verify: `npm run i18n:check` clean, server test of 1.1 green on the new `fa.json`, cost printed in the PR. Done 2026-12-12: 466 app texts and 90 Kai lines, the checker fixed 10, 5 more fixed by hand after reading the whole file (listed in `scripts/i18n/review-fa.md`); about $10.45 (36 Claude Fable calls $5.92, 40 gpt-6.2-astra calls $4.53), plus about $3.85 once to draft the notes of 3.2 and $1.31 for a first small run.
- [x] 3.5 `npm run i18n:csv` makes `docs/app-texts.csv`; `npm run i18n:translate` makes it at its end. Verify: 3.1 table test green; the file opens in Numbers with right Persian letters. Done: the table test is green; the file has a byte order mark (not opened in Numbers by an agent).
- [ ] 3.6 Not done: all other 23 languages through the new pipeline (`--redo-all <code>` per language, and `"approved": true`), and Kai's lines made ahead of time for them. Why: Hamid reviews the Persian quality first and then allows the other languages (his words, 2026-12-12). It is a line under "Next up" in `docs/roadmap.md`.

## 4. Docs

- [x] 4.1 Change `docs/product.md` 7.1 and 7.6, `docs/roadmap.md`, `AGENTS.md` and `apps/mobile/CLAUDE.md` with the exact lines in design.md ("Lines the build PR must change"); add `docs/app-texts.csv` to the generated-files table in `docs/parallel-work.md`; add the later item "Full right-to-left layout" to `docs/tech-debt.md` with the exact line in design.md ("Hamid decided", 3). Not done in b20: building full mirroring, why: Hamid made it a later change (2026-12-12). Verify: `docs/*.html` rebuilt by the pre-commit hook, `openspec validate --all --strict` passes. Done: group 2 changed `docs/product.md` 7.1, 7.6 (bullets 1 and 2) and `docs/tech-debt.md`; group 3 the 7.6 "Since b20" line, `AGENTS.md`, `apps/mobile/CLAUDE.md`, `docs/parallel-work.md` and `docs/roadmap.md`.

## 5. Rollout

- [x] 5.1 Quick check: Jest, typecheck and lint of both apps; one look on the simulator with the phone set to English, region Iran, time zone Tehran (welcome screen in Persian, right-aligned) and to English in the US (English). Done: Jest, typecheck and lint of both apps. Not done: the look on the simulator, why: the lead's rule for these builds (no simulator, Maestro or web runs).
- [ ] 5.2 Maestro flow `e2e/onboarding-language-guess.yaml` (area tag `onboarding`) that records `e2e/videos/b20-language-guess.mp4`: Persian guess → learn English → Persian picked → intro cards in Persian → Beginner → «میخوای به فارسی ادامه بدیم؟» → switch to English. Update `e2e/subflows/finish-onboarding.yaml` for the new order. Verify: the flow passes alone.
  - Not done yet (group 2 build): the Maestro flows still walk the old order (intro cards before the language pages, no "Keep going in …?" page). The shared subflows `e2e/subflows/intro-cards.yaml`, `to-level.yaml`, `to-kai-answers.yaml` (and the flows that call `intro-cards.yaml`) need the new order. Why: Maestro runs are skipped in V2 builds (the lead runs one integrated check), and an untested edit of every flow would be a guess; `b20-practice-minutes` app 2A changes the same subflows next.
- [x] 5.3 Per V2 rules: merge into `v2` when CI is green; Hamid's yes comes on the integrated build. Full tests (all onboarding flows, verifier agent `/opsx:verify` and `/code-review`) after that yes.

## Workflow follow-up

- After Hamid approves the Persian column of `docs/app-texts.csv`: run the new pipeline for the other 23 languages (task 3.6), one PR.
- `/opsx:archive` as the last commit, after Hamid's second yes.
