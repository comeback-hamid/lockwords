## 1. Mobile
- [x] 1.1 `src/i18n/index.ts`: `t`, `useT`, slots, plural forms (the language's own rule through `Intl.PluralRules`, English's rule without it), `getLanguage`, `setLanguage`, `addLanguage`, `isRightToLeft`. No new package.
- [x] 1.2 `src/i18n/en.json`: flat keys grouped by area.
- [x] 1.3 `__tests__/i18n.test.tsx`: key, slots, plural, fallback key by key, another language's plural rule, the hook draws again on a language change, every key is used, every plural has both forms.
- [x] 1.4 Kept screens and shared parts use `t()`: onboarding (hello, languages, welcome, level, word test, estimate, goal, the Kai chat's text box), the tab bar, New words (its own lines), Review home, the round, the word card, Make a sentence, the deck page, the chat parts, `QuestionScreen`, `LoadError`, `LockPhone`, `LevelChain`, `Kai`, the system pop-ups (`platform/dialog.ts`).
- [x] 1.5 Lint rule in `eslint.config.js` (text between tags, text props, `label` / `title` in an object). It runs in CI with `npm run lint`.
- [x] 1.6 All existing Jest tests pass with no edit (600 tests), typecheck and lint are green.
- [x] 1.7 One look on the simulator.
- Not done: the V1 screens V2 removes (`onboarding/interests`, `intro/*`, `(tabs)/progress`, `time-tab`, `goal-grid`, `placeholder-screen`). They are on the lint rule's skip list; their V2 streams build the new screens with `t()` and take them off the list.
- Not done: Kai's built-in English lines (`onboarding/kai-script.ts`, `MAKE_FAILED` and `TOO_MANY` in `new-words/chat.ts`). They are Kai's lines, not labels, and existing tests read the constants. Stream E builds the new chat.
- Not done: the names of the 13 languages in `onboarding/languages.ts`. The name is also sent to the server as the learner's answer. Stream F2 decides how a translated name is shown.
- Not done: the widget (`src/widgets/`, it cannot import app code) and the web-only parts (`*.web.tsx`, `platform/web-tab-bar`, `platform/key-hints`): V2 is iOS only for now.

## 2. Docs
- [x] 2.1 `apps/mobile/CLAUDE.md`: "How to add a text". `docs/roadmap.md`: F1 done.
