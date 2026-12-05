## Why
Hamid (2026-12-05) asked for a better way to teach the widget setup and said yes to plan "the automatic check".

Today the app never knows if the widget is on the phone. The learner taps "I set it up" and we trust it. So the card on Review home can go away while there is no widget, and we cannot count how many learners add it (`docs/product.md` section 2 lists "Widget added" as a key number). None of the about 60 apps we looked at on ScreensDesign checks this. iOS can tell an app which of its widgets are on the phone (`WidgetCenter.getCurrentConfigurations`), so we can.

Epic: 6 Widgets (`docs/roadmap.md`).

## What Changes
- **The app checks by itself.** On iOS, when the app comes back to the front, it asks iOS which Lockwords widgets are on the phone. When it finds one for the first time it tells the server (`POST /v1/widget/added`). The server keeps the time and closes the widget card for good.
- **Kai celebrates.** If the learner comes back to the how-to page and the widget is there, Kai cheers: "Your hard words are on your lock screen!" and the page closes after 2 seconds. A widget on the home screen counts too, with its own line: "Nice! It's on your home screen. The lock screen shows it more often."
- **"I set it up" goes away on iOS.** In its place, after a return with no widget found, the page says "Not there yet." with a "Stuck?" link. If iOS cannot answer (the check fails), the old "I set it up" button shows, as today.
- **"Stuck?" help:** four answers that each show one short tip: I can't find Add Widgets (the page scrolls to step 2) · Lockwords is not in the list (open Lockwords once, then try again; if still missing, restart the phone) · There is no room (tap the minus on a widget to remove it) · It asks for Face ID (unlock first: iOS needs it to change the lock screen).
- **Ask again once.** The X on the widget card now hides it for 2 days. After 2 days, if there is still no widget, the card comes back once. The second X closes it for good.
- **A first check on Hamid's iPhone before any build work:** does iOS list lock screen widgets in `getCurrentConfigurations`? If it does not, this change stops and comes back to Hamid.

Out of scope: Android (it gets the same idea later with `AppWidgetManager`), the step cards (`widget-step-guide`), picture in picture (`widget-pip-guide`), the web.

Analytics events: none (no analytics library yet). The server column `widget_added_at` gives the "Widget added" number.

Figma: widget card R1b https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4014-1391. The how-to page, Kai's cheer and the "Stuck?" sheet have no frame. (open) Hamid draws them, or says yes to the look on the simulator.

Easy mode: nothing. Other languages: 9 new text keys in 21 languages.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `widgets/mobile`: the check, Kai's cheer, "Not there yet", "Stuck?", the card's 2-day return.
- `widgets/server`: `POST /v1/widget/added`, `widget_added_at`, the card rule.

## Impact
- Server: two add-only columns on `users` (`widget_added_at`, `widget_card_closes`), one route, the card rule in `review/store.ts`. Old builds keep working: their `POST /v1/widget-card/close` counts as an X.
- App: the iOS part of `modules/lockwords-widget` (one Swift function), `src/widgets/installed.ts`, `app/widget-how-to.tsx`, new `src/widgets/stuck-sheet.tsx`, `(tabs)/review.tsx`, `api/client.ts`, 9 text keys in 21 languages.
- Needs a new native build (TestFlight).
- `docs/product.md` 7.2 and 7.4, `docs/architecture.md` (the route), `docs/roadmap.md`.
