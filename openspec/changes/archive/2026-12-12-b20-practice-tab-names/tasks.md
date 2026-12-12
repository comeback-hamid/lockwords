## 1. Server
- [x] 1.1 Tests first: `test/unit/kai-b20-practice-name.test.ts` (no fixed Kai line, prompt or stand-in says "Review"; the option is `tabPracticeNow` "Practice now"). Ran, saw 3 fail. Then `src/kai/script.ts` (new key `tabPracticeNow`, so kept translations of the old line are not used), `src/kai/tab.ts` (an old "Practice in Review" chip still works), `src/kai/abilities/decks.ts`, `src/llm/kai-chat.ts`, `scripts/kai-eval/*`, `scripts/kai-decks-try.ts`. Verify: 115 files, 799 server unit tests green; typecheck and lint green.

## 2. Mobile
- [x] 2.1 Tests first: `__tests__/practice-button.test.tsx` (11 tests: the button, My plan shown/hidden/bottom room, deck page shown/hidden/bottom room, the tap and its event). Ran, saw it fail (no `practice-button` module).
- [x] 2.2 `en.json`: `tabs.decks` "My plan", `tabs.review` "Practice", `kai.tab.backToReview` "Back to Practice", `deck.remove.message_*` "leave Practice"; new keys `common.practice`, `tabs.newWordsDot`. The web tab bar and `_layout.web.tsx` read their names through `t()`. `notes.json`: tab note and button note. The app's copy of Kai's script (`src/onboarding/kai-script.ts`) follows the server.
- [x] 2.3 `src/decks/practice-button.tsx`, used in `(tabs)/decks.tsx` and `deck/[id].tsx`; `practice_button_tapped` in `src/analytics/events.ts`; the widget's empty text "Swipe left in Practice". Verify: 224 suites, 1684 Jest tests green; typecheck and lint green.
- [x] 2.4 Tests that named the old tabs say the new names (`Tests replaced:` in the PR). New Maestro flow `e2e/flows/practice-button.yaml` (tag `decks`, records `b20-practice-tab-names`). Maestro flows and `e2e/web` specs follow the new names.
- [ ] 2.5 Not done: the look on the iOS simulator and the Maestro run, by the coordinator's words the lead session does one integrated simulator check for all b20 changes.
- [x] 2.6 `npm run i18n:translate` (24 languages, about $1.25), then `npm run i18n:check` green.

## 3. Docs
- [x] 3.1 `docs/product.md` (7.2 heading and a "Changed 2026-12-12" line, the tab bar, My plan, the deck page, Practice, Kai lines, the widget), `AGENTS.md` words table, `docs/events.md`, `docs/roadmap.md`.
- [x] 3.2 Figma V3: the Tab bar component reads "My plan · Practice · Kai" (every frame follows), KN3 chip "Back to Practice", a floating Practice button in D1, D1b, D1c, D3, D4 and Dark D1.
- [ ] 3.3 Not done: the note texts next to the Figma frames still say "Decks" and "Review" in places; they are notes, not screens.

## 4. Rollout
- [ ] 4.1 After Hamid's yes on the integrated build: the Maestro flows of the decks, review and kai areas, the browser tests, a verifier agent.

## Workflow follow-up
- `/opsx:archive` as the last commit.
