## Why
Hamid's evening feedback on build 17 (2026-12-09, items 114, 116, 117, 118): Kai's message after a round opened in a page of its own, so the learner never learned that Kai lives in the Kai tab. Kai's first line in the Kai tab came at once, with no typing. Nobody told the learner what the round Kai button on a card does. And the commitment page ("Keep it going?", 5 / 10 / 15 days) should go for now. Hamid was asleep and said: build, decide yourself.

## What Changes
- **Kai's message is a talk in the Kai tab (114).** After the round card, when Kai has a message the learner has not read, the app opens the Kai tab and Kai says the message in the chat, with its answers as options. The page `/review/kai-notice` and the Review screen "Kai has a message for you" (Figma KM1 to KM3) are removed. Back on Review, the next round starts. The line on top of the Kai tab ("Show message") starts the same talk in the chat.
- **Kai types first (116).** Every time the app sends the learner to the Kai tab (Add your own deck, Kai's message, the card's Kai button): typing dots, then one line with a pop and a soft tap, then the question's options.
- **A coach for the Kai button (117).** The first time the back of a card shows the round Kai button, a small green coach beside it says "Tap Kai to ask about this word", with a ring around the button. Once per install. It never takes a touch.
- **The commitment page is removed (118).** Nothing opens after the Day 1 card but what Review does next. Nothing reads `lockwords.commitment` any more.

## Capabilities
### Modified Capabilities
- `kai/mobile`: Kai's message is said in the Kai tab; Kai types first on every way in.
- `review/mobile`: Review sends the learner to the Kai tab for Kai's message; the Kai button's coach.
- `onboarding/mobile`: no commitment page.

## Impact
- App only: `src/app/(tabs)/kai.tsx`, `src/kai-tab/notice-talk.ts` (new), `src/kai-tab/start.ts`, `src/app/(tabs)/review.tsx`, `src/app/review/round.tsx`, `src/review/tutorial.tsx`, `src/review/kai-hint.ts` (new), the Kai button's ring in `src/review/flashcard.tsx`. Removed: `src/app/review/kai-notice.tsx`, `src/review/kai-notice-card.tsx`, `src/app/onboarding/commit.tsx`, `src/onboarding/commitment.ts`.
- Texts: 2 new keys (`kai.tab.backToReview`, `review.tutorial.kai`), 7 removed (`onboarding.commit.*`), in 24 languages.
- No server, API or table change. The same notice routes are called (`seen`, `reply`, `answer`, and the chat turn with `noticeId`).
