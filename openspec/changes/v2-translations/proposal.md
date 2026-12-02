## Why
V2 rule (`docs/product.md` 7.6): learners at A0 and A1 see the app's buttons, labels, questions, intro cards and tutorial in their own language. Everyone else sees the learned language. A switch in Profile lets anyone change it. Stream F1 moved every text into `en.json`; this change (stream F2 of `docs/v2/README.md`) translates it and turns the rule on.

## What Changes
- A script (`apps/mobile/scripts/translate.mjs`) translates `en.json` into one language with the strongest Claude model. It sends each key with its English text and a note on where it is shown. It only asks for keys that are missing or whose English text changed.
- 20 language files in `apps/mobile/src/i18n/locales/`: Persian, Arabic, Turkish, Spanish, Portuguese (Brazil), French, German, Italian, Russian, Ukrainian, Polish, Hindi, Urdu, Bengali, Indonesian, Vietnamese, Thai, Chinese (Simplified), Japanese, Korean.
- A code check (a Jest test, and `npm run i18n:check`) fails on a missing key, a broken `{slot}`, a missing plural form, a lost brand name, a short label that got much longer, or an English text that changed after the translation was made.
- The app picks its language: the learner's own language for A0 and A1 when `appLanguage` is not set, else the learned language; `appLanguage` (`native` or `target`) wins. No file for that language = English. English before the learner's language and level are both known.
- Profile → App language applies the choice at once.
- Persian, Arabic and Urdu (and Hebrew): app text is right-aligned and drawn in the font of its script. Layouts are not mirrored.

Out of scope: translating a language outside the list on first need (later, on the server); Kai's lines and all server texts; the names of languages on the onboarding list; full right-to-left layout; the widget; Android and the web.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `app-text/mobile`: the app's language follows the learner; 20 languages; right-aligned text.

## Impact
- App: `src/i18n/` (language files, plural rules, the language choice), `src/components/app-text.tsx` (new), the `Text` import of each screen, one line in the root layout and in Profile, `eslint.config.js`. No new package. No native change, so no new dev build.
- Script: `apps/mobile/scripts/translate.mjs` with `scripts/i18n/`. It needs `ANTHROPIC_API_KEY`.
- Server: nothing. Analytics events: none. Figma: none.
- Tests: new `__tests__/i18n-languages.test.ts`, `__tests__/app-language.test.tsx`, `__tests__/app-text.test.tsx`.
