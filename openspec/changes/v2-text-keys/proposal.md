## Why
V2 rule (`docs/product.md` 7.6): learners at A0 and A1 see the app's buttons and labels in their own language. Today every text is typed into a screen in English. Before the V2 screens are built (Wave 2) and translated (stream F2), all app text must come from one file with keys. This is stream F1 of `docs/v2/README.md`.

## What Changes
- New `apps/mobile/src/i18n/`: `en.json` (every text of the kept screens, flat keys grouped by area such as `onboarding.goal.title`) and `index.ts` (`t(key, vars?)`, the hook `useT()`, `{name}` slots, plural forms, `getLanguage` / `setLanguage` / `addLanguage`, `isRightToLeft`).
- The kept screens and shared parts read their texts with `t()`: onboarding, Review, the round, the word card, Make a sentence (Use it), the deck page, the tab bar, the chat parts, shared components, the system pop-ups.
- A lint rule fails on a text typed into a screen.
- **No learner sees a change.** The language is always English; every English text is the same as before. No translation in this change.

Out of scope: translations and the Profile switch (stream F2); V1 screens that V2 removes (interests, chat language, trial, paywall, hard words intro, Progress); Kai's lines and all texts from the server; the widget; the web-only parts.

## Capabilities
### New Capabilities
- `app-text/mobile`: where the app's own texts live and how a screen reads them.
### Modified Capabilities
None.

## Impact
- App: `src/i18n/` (new), a small edit in each kept screen and shared part, `eslint.config.js`. No new package. No native change, so no new dev build.
- Server: nothing. Analytics events: none. Figma: none (no look changes).
- Tests: one new file, `__tests__/i18n.test.tsx`. No existing test is changed.
