## Context
The widget card state is one column, `users.widget_card_closed_at`, set by `POST /v1/widget-card/close` (both X and "I set it up" call it). `expo-widgets` reloads timelines but cannot list the widgets on the phone. The app already has a local native module, `modules/lockwords-widget`, with an Android part only.

## Goals / Non-Goals
**Goals:** know which widget kinds are on the phone (for the green boxes); close the card by itself; count adds.
**Non-Goals:** Android; telling which wallpaper or which spot the widget is on; any tracking beyond one time stamp.

## Decisions
- **`WidgetCenter.shared.getCurrentConfigurations`** in a new iOS part of `modules/lockwords-widget` (one async function, returns the families: `accessoryRectangular`/`accessoryInline` = `lock`, `systemSmall`/`systemMedium` = `home`; StandBy uses `systemSmall`, so it counts as `home`). Apple documents it for iOS 14+, and accessory families exist since iOS 16. Whether it lists lock screen widgets on a real phone is not clear from the docs, so a check on Hamid's iPhone comes first (task 2.2). If it lists nothing, we stop and ask Hamid.
- **Check on `AppState` active**, not on a timer: iOS updates the list when widgets change, and the learner always comes back to the app after the editor.
- **The server keeps one time stamp** (`widget_added_at`), not the kinds: the page asks iOS each time, so it also sees a widget that was removed.
- **Card rule:** add-only column `widget_card_closes integer default 0`; `widget_card_closed_at` keeps the last close time. Old rows with `closed_at` set and `closes = 0` count as one close (they get the one come-back, which is what we want).
- **No push or reminder.** Only the card on Review home comes back.
- **Dev hook for Maestro:** a dev-only address (like today's `dev-widget-url`) that fakes the iOS answer, because Maestro cannot add a real widget.

## Risks / Trade-offs
- If iOS lists widgets late (cache), the green box comes a moment late. Mitigation: check again 1 second after coming to the front.
- A widget removed later is not seen. Fine for now: the card does not come back after an add.
- Needs a new native build.
