## Why
V2 gives the learner a plan for their next 1,000 words (`docs/product.md` 7.2). The app still has the V1 tabs New words · Review · Progress. This is stream C of `docs/v2/README.md`: the new tab bar, the Decks tab, the deck page and the Profile tab. The approved Figma screens (D1, D2, D3, D3b, D4, P1, P3) and `docs/product.md` are the spec.

## What Changes
- **Tab bar:** Decks (left) · Review (middle) · Profile (right). The app opens on Review. The New words tab and the Progress tab are gone.
- **Decks tab (D1):** the green band (title, count, bar, one sentence from the plan), the gray strip ("YOUR DECKS · 40", Edit), one row per deck (picture, name, words and learning, a chain of level squares), and a round Kai button that opens the Kai chat full screen with an X. The chat is today's chat, unchanged.
- **Edit mode (D2):** drag a row by its handle to move it, pull a row left to delete it. Started decks and single-word decks do not move. The first time Edit opens, one row slides left and back.
- **Deck page (D3, D4):** the deck's words. In a prepared deck a tap on a word opens its card alone, back side only (D3b). A deck that is not prepared shows the words only. A pull to the left removes a word. No bottom button.
- **Profile (P1):** you, your goal, settings, account, and "Your memory" with the diagram drawn in code. Log in page (P3) and a small how-to page for the lock screen widget.
- **`PlanView`:** band + strip + rows from a `Plan` object, with no navigation. The onboarding pop-up (stream E) shows it.
- **Server, small:** `GET /v1/memory`, `GET /v1/profile`, `PUT /v1/profile/words-per-day`, `PUT /v1/profile/app-language` (`apps/server/src/profile/`).
- **Removed:** the Progress screen, the meadow, the words map, the time switch, the deck page's chips, Restore, "Review this deck" and "Remove deck".

Out of scope: Kai changing the plan (stream H), translations of the app text (F2), Review (D), onboarding (E), signing in for real, deleting an account, changing the learned language or the goal.

## Capabilities
### New Capabilities
- `profile/mobile`: the Profile tab, the log in page, the widget how-to page.
- `profile/server`: the memory numbers and the profile as the app shows it.
### Modified Capabilities
- `decks/mobile`: the Decks tab, edit mode, the deck page and the word card.

## Impact
- App: `src/app/(tabs)/` (layout, `decks.tsx`, `profile.tsx`), `src/app/index.tsx` (start address), `src/app/kai.tsx` (the chat, moved out of the tabs), `src/app/deck/[id].tsx`, `src/app/login.tsx`, `src/app/widget-how-to.tsx`, `src/decks/`, `src/profile/`, `src/api/client.ts` (my calls), texts in `src/i18n/en.json`. No new package, no native change.
- Small edits outside the stream's folders, each needed to compile or to keep a rule: `src/onboarding/flow.ts` and `src/app/intro/paywall.tsx` (the start address is `/`), `src/auth/session-storage.ts` (one more key cleared on a fresh install), `src/platform/web-tab-bar.tsx` and `(tabs)/_layout.web.tsx` (tab names), `jest.setup.tsx`, `eslint.config.js`.
- Server: `src/profile/` (new), two lines in `src/app.ts` and `src/index.ts`. No table change.
- Docs: `docs/v2/contract.md` 6, both `CLAUDE.md` files, `docs/roadmap.md`, `docs/tech-debt.md`.
