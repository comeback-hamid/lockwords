## 1. Server
- [ ] 1.1 Tests first: a Kai tab test that the quiz's practice option and the deck-ready lines do not contain "Review". Run them, see them fail. Then change `src/kai/script.ts` (`tabPractice`), `src/kai/abilities/decks.ts` and `src/llm/kai-chat.ts`. Verify: server tests, typecheck, lint green.

## 2. Mobile
- [ ] 2.1 Tests first: tab labels "My plan · Practice · Kai" (phone and web), the Practice button on My plan (shown, hidden in Edit, loading, error, no plan; bottom room), on the deck page (shown in every deck state, hidden with a card open; bottom room), its tap opens `/(tabs)/review` and sends `practice_button_tapped`. Run them, see them fail.
- [ ] 2.2 `en.json`: new texts for `tabs.decks`, `tabs.review`, `kai.tab.backToReview`, `deck.remove.message_*`; new key `common.practice`; web tab bar and `_layout.web.tsx` read names through `t()`; `notes.json` tab note. Verify: Jest green.
- [ ] 2.3 `src/decks/practice-button.tsx`, used in `(tabs)/decks.tsx` and `deck/[id].tsx`; the event in `src/analytics`; the widget's empty text. Verify: Jest, typecheck, lint green; one look on the iOS simulator (My plan, a deck page, a long deck scrolled to the end).
- [ ] 2.4 Tests that name the old tabs get the new names (`tabs-v2`, `kai-tab`, `web-tab-bar`, `web-layout`, `widget-how-to`, Maestro flows, `e2e/web`), listed under `Tests replaced:` in the PR. New Maestro flow `e2e/flows/practice-button.yaml` (one area tag, `decks`) that records `e2e/videos/b20-practice-tab-names.mp4`.
- [ ] 2.5 `npm run i18n:translate` (remakes the changed keys in all 24 languages), then `npm run i18n:check` green.

## 3. Docs
- [ ] 3.1 `docs/product.md` lines listed in design.md, `AGENTS.md` words table, `docs/events.md` (`practice_button_tapped`), `docs/roadmap.md`. The Figma frames listed in design.md.

## 4. Rollout
- [ ] 4.1 After Hamid's first yes: the Maestro flows of the decks, review and kai areas, the browser tests, a verifier agent.

## Workflow follow-up
- `/opsx:archive` after Hamid's second yes.
