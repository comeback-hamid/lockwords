## Context
- The phone tab bar is `NativeTabs` in `src/app/(tabs)/_layout.tsx`. Labels already come from `t('tabs.decks')` and `t('tabs.review')`.
- The web tab bar (`src/platform/web-tab-bar.tsx`) and `_layout.web.tsx` still have the names as English literals ("Decks", "Review", "New words to review").
- The iOS tab bar floats over the screen. Tab screens keep `layout.tabBarClearance` (92 pt on iOS, 0 elsewhere) free at the bottom. My plan already passes `bottomSpace = tabBarClearance + 24` to `PlanView`.
- The deck page (`src/app/deck/[id].tsx`) is a stack page over the tabs, with no tab bar. Its `ScrollView` keeps `insets.bottom + 24` at the bottom. Its own comment says "There is no button to practice or start the deck"; `docs/product.md` says the same.
- Addresses that open the Review tab live outside the app's code: installed widgets (`lockwords://review`), scheduled reminders (`lockwords://review?first=`), and the analytics `screen` event (`route` = `/review`).

## Goals / Non-Goals
**Goals:** new names everywhere a learner reads them; one button that leads from the plan to practice.

**Non-Goals:** new icons, new routes, a "practice this deck" mode, any change to what a round holds.

## Decisions
- **Keep routes and code names; change only what users see.** Installed widgets and scheduled reminders hold `lockwords://review`. Renaming the route would break them until the widget timeline and reminders are made again, and would split the `screen` analytics by route. The words table in `AGENTS.md` already maps code to user words (`review` → Review), so the build adds lines, not a rename: `review` (tab) → **Practice**, `plan` / Decks tab → **My plan**. i18n key names (`tabs.review`, `tabs.decks`, `kai.tab.backToReview`) stay too; only their English text changes. A key rename would throw away every hand-fixed translation for nothing.
- **One button component** `src/decks/practice-button.tsx`, used by My plan and the deck page. It uses `ButtonPrimary` and theme tokens (no new token). It takes a `bottom` offset: `layout.tabBarClearance + space[12]` on My plan, `insets.bottom + space[12]` on the deck page. Both lists add the button's height (`layout.buttonHeight`) plus that gap to their bottom room, so the last row scrolls fully above it.
- **What the button does:** `router.navigate('/(tabs)/review')`. From the deck page this closes the deck page and selects the tab, the same as a tab tap. It does not pass the deck id. Practice follows importance order (the plan's order); a "this deck only" round would break the server's rule and is not asked for.
- **Hidden** in Edit mode (the button would sit on the rows being dragged), while there is no plan to practice (loading, error, "Make my plan"), and on a deck page while a word's card is open (the card has its own X).
- **The button label** is a new key `common.practice` ("Practice"), not `tabs.review`. The tab name note asks for "one short word" and the button is a verb. Today both read "Practice" in English; other languages may need a verb for the button and a noun for the tab.
- **Screen readers and Maestro:** on My plan "Practice" shows twice (tab and button). The button gets `testID="practice-button"` and role `button`; the tab keeps role `tab`. Maestro flows tap the button by id and the tab by text.
- **Kai's server lines** that name the tab change in the same build PR (text only, no API change): `tabPractice: 'Practice in Review'` becomes "Let's practice", and the prompt lines in `kai/abilities/decks.ts` and `llm/kai-chat.ts` say "Practice". Without this Kai would still send learners to "Review", the very mix-up this fixes.
- **The i18n note** for `tabs` in `scripts/i18n/notes.json` changes from "One short word" to "One or two short words" (for "My plan").
- **Translations:** after the English texts change, `npm run i18n:translate` remakes every key whose English changed, in all 24 languages (it compares with `scripts/i18n/made-from.json`). Then `npm run i18n:check` passes. Cost: a few cents.

## Docs and Figma the build must change
`docs/product.md` (in the build PR, not this one):
- Line 26: "tabs Decks · Review · Kai" → "tabs My plan · Practice · Kai".
- Line 109: "Review = two cards at an angle. Decks = a list." → the new names, same icons.
- Line 209: heading "7.2 Tabs: Decks · Review · Kai" → "My plan · Practice · Kai"; add a "Changed 2026-12-12 (build 20)" line with the rename and the button.
- Line 229: "The red dot on the Review tab" → "Practice tab".
- Line 231: "Decks (Figma page "Decks")" → "My plan"; add the floating Practice button.
- Line 241: the deck page. Today: "No "practice" or "start" button". New: a floating Practice button that opens the Practice tab; still no "start this deck".
- Lines 243, 283, 378, 386 ("Show my plan", "Back to Review", "Practice in Review", "never puts the English word Review"): the new names.
- Line 432: "No hard words · Swipe left in Review" → "in Practice".
- Line 259 "Review (Figma page "Review"): the main tab" → "Practice".

`AGENTS.md` words table: `review` (the tab) → Practice; `plan` → My plan (the tab).

Figma V3 (`r8NCAP58oDg6gIE0vaaFjl`):
- Every tab bar (R1, D1–D4, K1–K4, KN1–KN3, dark copies): labels "My plan · Practice · Kai". Best done once in the tab bar component on the Components page.
- D1, D4 and dark D1: the floating Practice button above the tab bar.
- D3 and D3 "not ready": the floating Practice button at the bottom.
- KN3: "Back to Practice".
- W3b and the empty widget look: "Swipe left in Practice".

## Risks / Trade-offs
- [The button covers part of the list] → the lists get the button's height as extra bottom room; a test checks the padding.
- [Two "Practice" on one screen confuse a screen reader] → different roles (tab, button); the button's label could add "Open Practice" if VoiceOver testing finds it unclear.
- [Old TestFlight builds hear Kai say "Practice" while their tab says "Review"] → only builds before this change, for a short time; V2 is not in the store.
- [Translations made by the model miss the meaning] → the note says "My plan" is the learner's plan of decks; `i18n:check` runs; Hamid checks Persian on his phone.

## Migration Plan
No data changes. Server text and app ship together in build 20. Rollback = revert the PR.
