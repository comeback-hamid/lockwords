## Why
Some learners mix up the Decks tab and the Review tab. They open a deck and look for a practice button inside it. The tab names do not say what each tab is for: one is where you practice, the other is your plan. (Hamid, 2026-12-12, build 20.)

Epic: V2, build 20 feedback (`docs/roadmap.md`, V2 section).

## What Changes
- The tab **Review** is shown as **Practice**. The tab **Decks** is shown as **My plan**. The **Kai** tab does not change. Order stays: My plan · Practice · Kai.
- Only what users see changes. Routes (`/review`, `/decks`), file names, code names, icon files and deep links (`lockwords://review`) stay as they are.
- A floating **Practice** button sits at the bottom of **My plan** and of a **deck page**. It is always visible and opens the Practice tab. On My plan it sits above the iOS floating tab bar. The last row can always scroll out from under it.
- From a deck page the button opens the Practice tab as it is. It does **not** start "this deck only": practice follows the plan's order.
- Every text that names the two tabs says the new name: the tab bar (phone and web), "Back to Practice" in the Kai tab, "Its words leave Practice" when a deck is removed, the empty widget ("Swipe left in Practice"), and Kai's server lines and its "Practice in Review" option.
- All of it goes through i18n keys. The changed English texts are translated again for all 24 languages.
- One new analytics event: `practice_button_tapped` with `from` (`plan` or `deck`).

Out of scope (other parallel changes or later): the minutes goal and the clock (`b20-practice-minutes`), animations, language guessing, level fit. New tab icons (the list icon and the two cards stay). The web side bar's look.

Figma (V3 file `r8NCAP58oDg6gIE0vaaFjl`, frames from `docs/screens.md`):
- D1–D4 (My plan, edit, deck page, deck not ready, shrunk band): https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6014-4 · https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6014-354 · https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6014-545
- R1 (the tab bar under Review): https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6008-5
- KN3 ("Back to Review"): https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6134-1364
- Dark D1: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-17837

Easy mode: nothing. Other languages: the renamed texts are made again in every language file (`npm run i18n:translate` remakes keys whose English changed). Persian and Arabic: the button keeps its place at the bottom; only its text is right-to-left.

## Capabilities
### New Capabilities
None.

### Modified Capabilities
- `decks/mobile`: the tab names (My plan, Practice) and the floating Practice button on My plan and on the deck page. (This capability lives in the unarchived V2 changes, `v2-decks-profile`; this change adds requirements next to them.)

## Impact
- App: `src/app/(tabs)/_layout.tsx`, `_layout.web.tsx`, `src/platform/web-tab-bar.tsx` (labels through `t()`), `src/app/(tabs)/decks.tsx`, `src/app/deck/[id].tsx`, one new shared component `src/decks/practice-button.tsx`, `src/i18n/en.json` + 24 files in `src/i18n/locales/`, `scripts/i18n/notes.json`, the widget's empty text (`src/widgets/timeline.ts`, `lockwords-widget.tsx`), `src/analytics` (one event).
- Server: text only, no API shape change: `src/kai/script.ts` (`tabPractice`), Kai's prompt lines in `src/kai/abilities/decks.ts` and `src/llm/kai-chat.ts` that name "Review".
- Tests that name the tabs get the new names (listed under `Tests replaced:` in the PR): `tabs-v2`, `kai-tab`, `web-tab-bar`, `web-layout`, `widget-how-to`, Maestro flows that tap "Decks" or "Review", `e2e/web/*.spec.ts`.
- No new package. No native build needed for the names; the build after it carries the widget text.
- Docs: `docs/product.md` and `AGENTS.md` (words table) in the build PR, not in this spec PR (see design.md).
