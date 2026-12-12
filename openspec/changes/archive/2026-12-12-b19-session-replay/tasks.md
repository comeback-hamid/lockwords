## 1. App
- [x] 1.1 Test first: `replayOptions` (phone on, web off, what is hidden) and the chat bubble's mask (`__tests__/analytics-replay.test.tsx`)
- [x] 1.2 `@posthog/react-native-plugin` 3.0 in `apps/mobile`
- [x] 1.3 `replayOptions(web)` in `src/analytics/start.ts`, passed to the PostHog client
- [x] 1.4 `MaskView` (`src/analytics/mask.tsx`) around every `ChatBubble`
- [x] 1.5 PostHog project: recordings already allowed (the public config answers `sessionRecording` with no sample rate)

## 2. Docs
- [x] 2.1 `docs/events.md`, `docs/product.md` section 8, `apps/mobile/CLAUDE.md`, `docs/roadmap.md`

## 3. Deliver
- [x] 3.1 TestFlight build 19 (IN_BETA_TESTING, Testers group, 2026-12-11)
  Not done: a first recording seen in PostHog, because no tester has opened build 19 yet; Hamid checks it in PostHog → Session replay.
