## Why
Hamid approved over-the-air updates on 2026-12-14. Today every fix, even one line of JavaScript, needs a new TestFlight or store build, and Apple's review for the store. With EAS Update a JavaScript fix reaches phones in minutes.

Epic: release and delivery (`docs/testflight.md`, `docs/android-release.md`; `docs/roadmap.md`).

## What Changes
- The app gets `expo-updates`. At every cold start it checks for a newer update, opens at once with the code it has, downloads in the background, and uses the new code at the next cold start. It never restarts in the middle of a session.
- `runtimeVersion` is the project's **fingerprint**, so an update reaches only builds with the same native code. (The app version stays `1.0.0` across builds, so `appVersion` would not be safe.)
- Two channels: `preview` (TestFlight and our phones, the default) and `production` (App Store and Play Store). The build scripts pick it with `LOCKWORDS_UPDATE_CHANNEL`; `plugins/with-update-channel.js` writes it into the app, so the channel is not part of the fingerprint. `eas.json` has the same profiles.
- `npm run update:preview` / `update:production` (`scripts/ota-update.sh`): committed code only, the bundle must talk to the cloud, production only after preview was checked.
- PostHog: person properties `update_id`, `update_channel`, `update_embedded`; event `app_update_downloaded`.
- `docs/ota-updates.md`: what can go over the air, what needs a build, how to roll back.

Out of scope: sending any real update; a store build; code signing of updates; an in-app "restart to update" button; EAS Build.

Analytics events: `app_update_downloaded` (new), three new person properties.

Figma: none (no screen changes).

Easy mode: nothing. Other languages: nothing (no new text).

## Capabilities
### New Capabilities
- `updates/mobile`: over-the-air updates, channels, the runtime version rule.
### Modified Capabilities
None.

## Impact
- App: `expo-updates` is a native package: the next TestFlight build is the first that can take updates. `src/updates/ota.ts`, `src/analytics/start.ts`, `src/analytics/events.ts`, `app.json`, `eas.json`, `plugins/with-update-channel.js`, `jest.setup.tsx`.
- Scripts: `scripts/ota-update.sh`, `scripts/ios/testflight.sh`, `scripts/android-release.sh`.
- Docs: `docs/ota-updates.md`, `docs/events.md`, `docs/testflight.md`, `docs/android-release.md`, `docs/architecture.md`, `docs/roadmap.md`.
- Expo: channels `preview` and `production` exist on `@dailydoses/lockwords` (made 2026-12-14). The account is on the Free plan.
