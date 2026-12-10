## Why
Hamid (2026-12-09, build 17 feedback, item 120): "Rate and review: ask with Apple's / Google's native prompt at a good moment (decide: e.g. after a happy moment such as a finished round on day 3+, never in the first session, at most as the OS allows)."

Today the app never asks for a rating. Ratings help new learners trust the app in the store. A prompt at a bad moment (the first session, after an error, in the middle of a card) gets bad ratings or none, so the moment matters.

Hamid was asleep and said "decide yourself". The details below are the helper's choice; the open calls are in the PR.

## What Changes
- **The phone's own prompt, nothing else.** The app calls Apple's review prompt (StoreKit) or Google's In-App Review through `expo-store-review`. No screen, card or question of our own before it ("Do you like the app?"): Apple's rules ask for the prompt alone.
- **The moment:** about 3 seconds after a round card came in the Review tab (its confetti is over), and only when the round went well.
- **The rule:** rounds finished on at least 3 different review days; not on the install day; at most once in 60 days and 3 times in 365 days; never twice in the same app version.
- **What the phone keeps:** one small value (`lockwords.rate`): the install day, the count of review days with a round, when we asked, the version we asked in. Delete account and a fresh install clear it.

Out of scope: a "Rate the app" row in Profile, a link to the store page, any server part, asking after other happy moments (a streak, a mastered word).

Analytics events: `review_prompt_shown` (one, when the app asks the phone for the prompt). The `track()` helper is built in another change; here a comment marks the place.

Figma: nothing. The prompt is drawn by the phone.

Easy mode: nothing. Other languages: nothing (no new text; the phone shows the prompt in its own language).

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `review/mobile`: the rating prompt after a round card.

## Impact
- App: new folder `src/rate/` (`rule.ts`, `state.ts`, `ask.ts`, `store-review.ts`, `store-review.web.ts`), one line in `(tabs)/review.tsx`, a count of failed saves in `src/review/saver.ts`, the new key in `SECURE_KEYS`, a Jest stand-in in `jest.setup.tsx`.
- New native package: `expo-store-review` (the Expo way to the phone's prompt). Needs a new native build.
- No server change.
- `docs/product.md` 7.2 ("Rate the app"), `docs/roadmap.md`, `apps/mobile/CLAUDE.md`.
