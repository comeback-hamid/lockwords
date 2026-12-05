## 1. Server
- [ ] 1.1 Tests first: `POST /v1/widget/added` (first, second, bad body, 401) and the card rule (never closed, 1 day, 3 days, twice, widget saved). Run them, see them fail.
- [ ] 1.2 Add-only migration: `users.widget_added_at`, `users.widget_card_closes`. The route, the store, the card rule.

## 2. Mobile
- [ ] 2.1 Tests first: `__tests__/widget-added.test.tsx` (check on return, one call only, Kai's two lines, "Not there yet.", the four tips, the fallback button, the card's come-back). Run them, see them fail.
- [ ] 2.2 Check on Hamid's iPhone first: a debug build that logs what `getCurrentConfigurations` returns with a lock screen widget and with a home screen widget. If the lock screen widget is not listed: stop, tell Hamid.
- [ ] 2.3 iOS part of `modules/lockwords-widget` and `src/widgets/installed.ts`.
- [ ] 2.4 The check on `AppState` active; `api.widgetAdded()`; the card on Review home.
- [ ] 2.5 How-to page: Kai's cheer, "Not there yet.", `stuck-sheet.tsx`, the fallback button. 9 text keys in 21 languages.
- [ ] 2.6 Maestro flow `e2e/flows/widget-added-check.yaml` (area tag `widget`, dev hook fakes the answer), records `e2e/videos/widget-added-check.mp4`.
- [ ] 2.7 Jest, typecheck, lint (app and server).

## 3. Docs
- [ ] 3.1 `docs/product.md` 7.2 and 7.4, `docs/architecture.md`, `docs/roadmap.md`.

## 4. Rollout
- [ ] 4.1 Native build on Hamid's iPhone; add the widget for real; video 1; wait for his yes.
- [ ] 4.2 After his yes: the full tests; video 2; his second yes; archive.
