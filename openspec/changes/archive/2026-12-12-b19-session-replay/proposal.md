## Why
Hamid (2026-12-11): "is PostHog recording the screen?" It was not: the app sent events only. He said "Yes, turn it on." Screen recordings show where learners get lost (for example between the Decks tab and Review), which events alone cannot show.

Epic: 9 Launch prep (`docs/roadmap.md`).

## What Changes
- **The phone app records the screen** with PostHog session replay. It uses PostHog's native plugin `@posthog/react-native-plugin` (3.0, the one `posthog-react-native` 5 loads). Recording runs only where analytics already runs: a release build on the cloud server. The web app does not record.
- **Private:**
  - Every text box is hidden.
  - Every chat bubble is hidden (`MaskView` in `ChatBubble`), so what the learner writes and what Kai says never shows. This covers the Kai tab, the onboarding chat and Make a sentence.
  - No console logs and no network calls are recorded.
  - Pictures and the cards' words show: they are our content, not the learner's.
- **How many sessions are kept** is set in the PostHog project, not in the app. Today the project keeps all of them (no sample rate). That is fine for the testers; lower it before a big launch if the free plan runs out.

Out of scope: recording the web app, feature flags, surveys.

## Figma
None. No screen changes. No new text.

## Capabilities
### Modified Capabilities
- `analytics/mobile`: adds screen recording, with what is hidden.

## Impact
- App: `src/analytics/start.ts` (`replayOptions`), new `src/analytics/mask.tsx` (`MaskView`), `src/components/chat/chat-bubble.tsx` (wrapped in `MaskView`). New test `__tests__/analytics-replay.test.tsx`.
- Package: `@posthog/react-native-plugin` (native, iOS and Android). **Needs a new native build** (TestFlight build 19). On iOS it gets posthog-ios through Swift Package Manager.
- Server: nothing. PostHog project: nothing to change (recordings were already allowed).
- Docs: `docs/events.md`, `docs/product.md` (section 8), `apps/mobile/CLAUDE.md`, `docs/roadmap.md`.
- To do by Hamid before the App Store release: the App Store privacy answers must also say the app collects "Other usage data" for analytics (screen recordings).
