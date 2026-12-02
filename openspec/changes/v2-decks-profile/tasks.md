## 1. Server (small)
- [x] 1.1 `src/profile/memory.ts`: words per stage and the three totals; the gaps come from the swipe rule itself.
- [x] 1.2 `src/profile/store.ts`, `routes.ts`: `GET /v1/memory`, `GET /v1/profile`, `PUT /v1/profile/words-per-day`, `PUT /v1/profile/app-language`. Wired in `app.ts` and `index.ts`.
- [x] 1.3 Tests: `test/unit/profile-view.test.ts`, `test/integration/profile-view.test.ts`. `openapi.json` and the app's `schema.ts` made again.

## 2. App
- [x] 2.1 `PlanView` (`src/decks/plan-view.tsx`): band, strip, rows from a `Plan`; pushed early for stream E.
- [x] 2.2 Tab bar Decks · Review · Profile; the start address opens Review; the Kai chat moved to `/kai` with an X.
- [x] 2.3 Decks tab: load, error, no plan yet ("Make my plan"), the Kai button.
- [x] 2.4 Edit mode: drag to move (`PUT /v1/plan/order`), pull left to delete (`DELETE /v1/plan/decks/{id}`), the one-time slide hint.
- [x] 2.5 Deck page and the word card (back side only).
- [x] 2.6 Profile with the memory diagram; Words a day, App language and Translations in chat are saved; the log in page and the widget how-to page.
- [x] 2.7 Removed: Progress screen, meadow, words map, time switch and their tests.
- [x] 2.8 All text through `t()`. Jest, typecheck and lint green. One look on the simulator.
- Not done: **Log in.** The page is built; the three buttons do nothing and a line says so. Signing in with Apple, Google or an email code needs the accounts set up first (`docs/tech-debt.md`).
- Not done: **Delete account.** The row is there and does nothing: the server has no route to delete an account yet.
- Not done: **Languages** row and the goal's **Change**. Changing the learned language or the goal means a new plan; that belongs to the Kai chat (stream H). The Languages row is there to read; "Change" is left out of the goal box.
- Not done: **App language** only saves the choice. The texts stay English until stream F2 adds the translations.
- Not done: the brand marks on the Apple and Google buttons (text only for now).

## 3. Docs
- [x] 3.1 `docs/v2/contract.md` 6, `apps/mobile/CLAUDE.md`, `apps/server/CLAUDE.md`, `docs/roadmap.md` (row C), `docs/tech-debt.md`.
