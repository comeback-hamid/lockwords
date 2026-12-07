## Why
Hamid (2026-12-05) asked for a better widget guide with "the automatic check": a widget that is set up shows "a big green box … with a big tick" on the how-to page.

Today the app never knows if a widget is on the phone. The learner taps "I set it up" and we trust it. So the card on Review home can go away while there is no widget, and we cannot count how many learners add it (`docs/product.md` section 2 lists "Widget added" as a key number). iOS can tell an app which of its widgets are on the phone and of which kind (`WidgetCenter.getCurrentConfigurations`), so we can.

Epic: 6 Widgets (`docs/roadmap.md`).

## What Changes
- **The app checks by itself.** On iOS, when the app starts and when it comes back to the front, it asks iOS which Lockwords widgets are on the phone: a lock screen kind, a home screen kind, both or none. The how-to page uses this for its green boxes (`widget-guide-page`).
- **The server keeps the first time.** The first time the app finds any Lockwords widget it tells the server (`POST /v1/widget/added`). The server keeps the time and closes the widget card on Review home for good.
- **"I set it up" goes away** on iOS.
- **Ask again once.** The X on the widget card hides it for 2 days. After 2 days, if there is still no widget, the card comes back once. The second X closes it for good.
- **A test on Hamid's iPhone first:** does iOS list lock screen widgets and home screen widgets for the app? If not, this change stops and comes back to Hamid.

Out of scope: the page itself (`widget-guide-page`), Android (it can get the same with `AppWidgetManager` later), the web.

Analytics events: none (no analytics library yet). The server column `widget_added_at` gives the "Widget added" number.

Figma: widget card R1b https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4014-1391. No new screen.

Easy mode: nothing. Other languages: nothing (no new text).

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `widgets/mobile`: the check, the card's 2-day return, no "I set it up".
- `widgets/server`: `POST /v1/widget/added`, `widget_added_at`, the card rule.

## Impact
- Server: two add-only columns on `users` (`widget_added_at`, `widget_card_closes`), one route, the card rule in `review/store.ts`. Old builds keep working: their `POST /v1/widget-card/close` counts as an X.
- App: the iOS part of `modules/lockwords-widget` (one Swift function), `src/widgets/installed.ts` (the kinds on the phone, for the page), `(tabs)/review.tsx`, `api/client.ts`.
- Needs a new native build (TestFlight).
- `docs/product.md` 7.2 and 7.4, `docs/architecture.md` (the route), `docs/roadmap.md`.
