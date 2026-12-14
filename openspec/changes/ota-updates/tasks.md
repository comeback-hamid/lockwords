## 2. Mobile
- [x] 2.1 Tests first: `__tests__/ota-updates.test.ts` (app.json, eas.json, the channel plugin, current update, the watch, analytics). Run them, see them fail.
- [x] 2.2 `npx expo install expo-updates`; `app.json` (`owner`, `runtimeVersion` fingerprint, `updates`, `extra.eas.projectId`); `eas.json`.
- [x] 2.3 `plugins/with-update-channel.js`; channel in `scripts/ios/testflight.sh` (default preview) and `scripts/android-release.sh` (default production), each checked after prebuild.
- [x] 2.4 `src/updates/ota.ts` (`currentUpdate`, `watchUpdates`, `reportUpdates`) and `startAnalytics`; `expo-updates` stand-in in `jest.setup.tsx`.
- [x] 2.5 `scripts/ota-update.sh`, `npm run update:preview` / `update:production`.
- [x] 2.6 Jest, typecheck, lint, i18n check, `npx expo config --type public`, a prebuild into the worktree (gitignored) to read Expo.plist and AndroidManifest.xml, fingerprints equal for both channels and before and after prebuild, a dry run of the update script (`LOCKWORDS_NO_SEND=1`).
- [ ] Not done: a Maestro flow and a video. Why: no screen changes; nothing to see until a real update is sent (Hamid: no real update in this change).

## 3. Docs
- [x] 3.1 `docs/ota-updates.md`, `docs/events.md`, `docs/testflight.md`, `docs/android-release.md`, `docs/architecture.md`, `docs/roadmap.md`.

## 4. Rollout
- [ ] 4.1 Not done: the first build with `expo-updates` (next `npm run ios:testflight`). Why: no store build in this change (Hamid's brief).
- [ ] 4.2 Not done: the first real update to `preview`, checked on TestFlight. Why: no real update in this change.
