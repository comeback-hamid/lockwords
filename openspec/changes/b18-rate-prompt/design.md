## Context
A round ends in `src/app/review/round.tsx`: `showRoundEnd()` sets the round store's phase to `end` with the round card. The store (`src/review/round-store.ts`) can be listened to. Another build-18 change edits `round.tsx`, so this change stays out of it.

## Goals / Non-Goals
**Goals:** ask at a happy moment only; never annoy; never cover the confetti; no own question.
**Non-Goals:** knowing whether the phone showed the prompt or what the learner chose (the phone does not tell an app).

## Decisions
- **`expo-store-review`**, checked against the Expo SDK 58 docs. `isAvailableAsync()` first (false on TestFlight and where the phone has no prompt), then `hasAction()`, then `requestReview()`. `hasAction()` alone is not enough: with a store link in `app.json` it is true and `requestReview()` would open the store.
- **A listener on the round store, mounted by the Review tab** with `useFocusEffect(watchRounds)`: it runs only while the tab is in view, and leaving the tab drops a prompt that waits. The moment is the change from phase `round` to `end` on the same items. A round card put back after a restart comes with `setRound`, so it is not that change.
- **"Went well" without the swipe direction.** The round's log has no direction. A first Hard puts a copy of the card at the end of the round (`cameBack`), so a word with two card items was Hard. Good = words with no copy + right practice answers; at least 60 % of at least 5. Too easy counts as good.
- **"Could not save":** `saver.ts` counts saves that failed for good (`failedSaves()`). The listener compares the count at this round card with the count at the last one.
- **Review days are counted on the phone**, with `reviewDayOf` (the day changes at 04:00). The server's streak is not used: a streak breaks, and a learner who came on 3 days with a gap is as good a moment. The install day is the review day the Review tab first came into view. The very first round is full screen (not in the tab), so it is not counted.
- **Wait 3 s**, not 1.5: the streak card's confetti runs 2.6 s, and the first round card of day 3 is often that card.
- **Our own limits on top of the phone's:** once in 60 days, 3 in 365 days, once per app version (`Constants.expoConfig.version`). We save an ask after `requestReview()` returns. If it throws, nothing is saved.
- **Web:** `store-review.web.ts` answers "no prompt". Jest: `expo-store-review` is mocked as "no prompt" for every test.

## Risks
- An update to this build starts the count at 0 for learners who already have the app: they are asked after 3 more review days. Fine.
- On the simulator and in debug builds iOS shows the prompt on every ask; on TestFlight it never shows. Only an App Store build shows Apple's real limit.
