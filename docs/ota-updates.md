# Over-the-air updates (EAS Update)

Set up 2026-12-14 (Hamid approved it that day). A fix in the app's JavaScript can now reach phones in minutes, with no new TestFlight or store build.

## How it works
- The app has `expo-updates`. At every **cold start** it asks Expo's server: "is there a newer update for me?"
- The app opens at once with the code it already has. A new update downloads **in the background**.
- The phone uses the new update at the **next cold start**. The app never restarts by itself in the middle of a session.
- A cold start means the app was closed (swiped away) or the phone killed it. Coming back from the background is not a cold start.
- So a learner usually sees an update on their second start after it was sent.

## Two channels
| Channel | Which builds listen on it |
|---|---|
| `preview` | TestFlight builds, and builds on our own phones. **The default.** |
| `production` | Builds for the App Store and the Play Store. |

The channel is set when the app is built, not later:
- iPhone: `npm run ios:testflight` makes a `preview` build. A build meant for the **App Store**: `LOCKWORDS_UPDATE_CHANNEL=production npm run ios:testflight`. Apple sends one build to TestFlight and to the App Store, so pick production only for the build you will send to the store.
- Android: `npm run android:release` makes a `production` build (for the Play Store). A test APK: `LOCKWORDS_UPDATE_CHANNEL=preview npm run android:release`.
- Both scripts print the channel and stop if the built app does not have it.
- `plugins/with-update-channel.js` writes the channel into the app. `eas.json` has the same two channels, for the day we use EAS Build.

## Send an update
Always **preview first**, check it on TestFlight, then production.

```bash
# 1. Commit your change. An update is made from committed code only.
npm run update:preview -- "Fix the deck title"
# 2. On a TestFlight phone: close the app, open it (it downloads), close it, open it again (it uses the update). Check.
# 3. The same commit to the store phones:
LOCKWORDS_PREVIEW_CHECKED=1 npm run update:production -- "Fix the deck title"
```
- The script (`scripts/ota-update.sh`) reads `EXPO_TOKEN` from `~/.config/lockwords/secrets.env`. It bundles the app, checks the bundle talks to the cloud server (not `localhost`), then sends it.
- It prints the runtime version of iOS and Android. An update only reaches builds with the same runtime version.
- Step 3 bundles the same commit again. To send the exact preview bundle instead: `npx -y eas-cli@28.3.1 update:republish --channel preview --destination-channel production` (in `apps/mobile`, with `EXPO_TOKEN` set as in "Roll back").
- To try it with no sending: `LOCKWORDS_NO_SEND=1 npm run update:preview -- "test"`.
- Updates show on https://expo.dev/accounts/dailydoses/projects/lockwords/updates.

## What can go over the air, and what needs a new build
**Over the air (no new build):**
- JavaScript and TypeScript code: screens, rules, fixes, the API client.
- App texts and translations (`src/i18n/`).
- Images, sounds and videos the JavaScript loads (`assets/` used through `require`).
- Paywall screens and any other screen made in React Native.
- Analytics events.

**Needs a new store build:**
- A new or upgraded native package (anything added with `npx expo install` that has iOS or Android code), and an Expo SDK upgrade.
- The widget (`expo-widgets`, `modules/lockwords-widget`): its layout, sizes and native code.
- Permissions (microphone, notifications) and their texts.
- Native settings in `app.json`: plugins, icon, splash, bundle ID, `infoPlist`, Android settings.
- Anything in `plugins/`.

You do not need to judge this by hand. The runtime version is the project's **fingerprint**: a hash of everything native. If a change touches native code, the fingerprint changes, and the update simply does not reach older builds. Make a new build for that change.

## Roll back
A bad update? Do one of these, then check on a phone (two cold starts):
- **Send the last good update again:** `npx -y eas-cli@28.3.1 update:republish --channel production` and pick the good update from the list (run it in `apps/mobile` with `EXPO_TOKEN` set: `set -a; . ~/.config/lockwords/secrets.env; set +a`).
- **Go back to the code built into the app:** `npx -y eas-cli@28.3.1 update:roll-back-to-embedded --channel production`.
- Or fix the code, commit, and send a new update (preview first).

## Why the fingerprint, not the app version
`runtimeVersion` decides which builds may take an update. We use `{ "policy": "fingerprint" }`.
- Our app version stays `1.0.0` across many builds. With the `appVersion` policy, every build would share one runtime, so an update made for new native code could land on an old build and crash it.
- The fingerprint changes by itself when native code changes, so that cannot happen.
- The channel is **not** part of the fingerprint (it is written by a plugin at build time), so a preview build and a production build of the same code have the same runtime. One update can go to both, and `update:republish` can copy a checked preview update to production.

## In analytics (PostHog)
- Person properties `update_id`, `update_channel`, `update_embedded` (true = no update yet, the code built into the app). Set at app start.
- Event `app_update_downloaded` (`update_id`) when a new update finished downloading. See `docs/events.md`.

## Limits
- The Expo account `dailydoses` is on the **Free** plan (checked 2026-12-14). EAS Update on Free has a monthly limit of updated users and of download traffic; see https://expo.dev/pricing. When the app has more users than that, Hamid needs a paid plan.
- Dev builds (`npm run ios`) and Jest never use updates. The web app never does either: it is always the newest deploy.
- Iran: EAS Update works with the VPN off (tested 2026-11-16, `AGENTS.md`).
