# e2e (Maestro)

Each flow has exactly **one** area tag (V2, 2026-12-02): `onboarding`, `review`, `decks` (the Decks tab and deck pages), `profile`, `kai` (the chat behind the Kai button), `widget` (and `platform` for app-wide checks). The V1 tags `new-words` and `my-words` are gone with their tabs.
When to run flows: after Hamid's first yes (`AGENTS.md`, "How every change goes"). Only the change's own flow may run before it.
A feature flow records a video. After the full tests it is video 2 for Hamid:
```yaml
- startRecording: <change-name>     # a plain name; `npm run e2e` copies it to e2e/videos/<change-name>.mp4
# ... steps ...
- stopRecording
```
Flows that call the server need the local stack: `npm run dev:up`. Pick a simulator with `MAESTRO_DEVICE=<udid>`.
Parallel sessions run their own Metro: `LOCKWORDS_METRO=localhost:<port> npm run e2e` makes every `launchApp` load the app's code from that port (default 8081).
Run: `npm run e2e` (all) or `npm run e2e -- --areas review,decks`. A few flows again after a fix: `npm run e2e -- --flows word-card,first-run` (file names without `.yaml`). `LOCKWORDS_E2E_KEEP=<folder>` keeps Maestro's screenshots of failed steps and its logs in that folder. Needs the dev build installed on a booted iOS simulator (`cd apps/mobile && npm run ios`).
Videos (`e2e/videos/*.mp4`) are not committed; link them in the PR.

## V2 flows (2026-12-02)
- **Shared steps:** `subflows/finish-onboarding.yaml` = `to-plan.yaml` (intro cards → English, speaks Spanish → Intermediate → word test ≈ 2,100, A2 → Work → 10 words a day → Kai's chat → the plan box) + `first-round.yaml` (the tutorial, 10 words, the two quick checks, Review home "All cards done"). The stand-in deck's words are "my word 1" to "my word 20".
- **The stand-in AI** (server with no keys) answers the same every run: the onboarding Kai asks 3 questions in English; the Kai chat behind the Kai button speaks **Spanish** (it was written for Spanish learners: `src/kai/abilities/plan.ts`, `src/llm/kai-chat.ts`); plans for English come from the templates, tailored by the stand-in.
- **Local-only server routes for flows** (mounted only with no image key and not in production, never in `openapi.json`): `POST /dev/clock {"days": n}` moves the review clock n days forward (`review-next-day`; the runner sets it back to 0 before a run); `POST /dev/v1-learner {"userId"}` turns a learner into a V1 learner with no plan (`v1-learner`). `onboarding-resume` also uses the stand-in picture wait (`POST /dev/fixture-picture-ms`) to keep "Making your plan" on screen; the runner sets it back to 0 before a run. Flows call them with `runScript` (`e2e/scripts/`); the runner passes the server's address as `${LOCKWORDS_API}`.
- **The intro's Next button** sometimes does not take a synthetic tap on the simulator (Kai keeps the screen moving). `subflows/intro-next.yaml` taps once more when the next card did not come.

## A full pass: what the server and the simulator need (found on 2026-11-23)
- **No real AI.** Start the local server without `OPENAI_API_KEY` and `ANTHROPIC_API_KEY` in its environment (`env -u OPENAI_API_KEY -u ANTHROPIC_API_KEY ...`). The shell exports them, and with the image key every deck in a flow calls the real image model.
- **Slow pictures for the flows that need them.** A flow that checks the "drawing the pictures" wait is listed in `e2e/slow-pictures.txt` (V2: none today; `deck-pictures` was a V1 New words flow). `npm run e2e` runs those flows last, in a second pass: it sets the local server's stand-in picture wait to 30 seconds (`POST /dev/fixture-picture-ms`, local stack only), runs them, and puts the wait back to 0. Every other flow gets its pictures at once. The server's address is read from `apps/mobile/.env.local` (or `LOCKWORDS_API`). A server with a real image key has no such route: the runner says so and fails.
- **`chat-translate-keyboard` needs the on-screen keyboard.** It reads the keyboard's "Emoji" key. A simulator with "Connect Hardware Keyboard" on shows no keyboard and the flow fails after 30 seconds. Simulator "LW New words 2" is set up right. (V2 has no such flow today.)
- **A long run is started detached** (`nohup ... &`). A run tied to the desktop app is cut when the app restarts, in the middle of a recording.

A flow that is on main but no longer fits the product is parked in `e2e/quarantine.txt` (with the reason) until Hamid decides. `npm run e2e` skips parked flows.

## Android
The same flows run on Android: `npm run e2e -- --platform android` (or `LOCKWORDS_PLATFORM=android npm run e2e`), with `--areas` as on iOS. Added 2026-11-25.
- **What it needs:** one running Android emulator or phone (`adb devices`), the **optimized debug build** on it (`cd apps/mobile && npx expo run:android --variant debugOptimized --port <your Metro port>`), Metro on that port, and the local stack. The plain `debug` build is too slow for the flows: its native code is not optimized, the Progress meadow then takes 117 ms per frame (30 ms optimized), the screen never comes to rest and Maestro hangs on the next tap (`progress-home`, found 2026-11-25). With an iOS simulator booted too, the runner picks the first Android device; `MAESTRO_DEVICE=emulator-5554` names one.
- **Kai holds still in the flows** (since 2026-12-08): put `EXPO_PUBLIC_KAI_STILL=1` in `apps/mobile/.env.local` and start Metro again. The V3 Kai moves its layers all the time. Maestro on Android lists every view with its place on screen and waits for the screen to rest before and after each tap, so with a moving Kai every tap took 1 to 4 minutes and a full pass never ended. The setting only works in a dev build (`src/kai/still-for-tests.ts`); a release build always moves Kai. The runner warns on Android when it is missing.
- **A slow first start:** on a very busy Mac the app's first screen can take 90 seconds or more after a data wipe. `LOCKWORDS_E2E_FIRST_SCREEN_MS=180000` gives that run a longer wait (default 60 seconds on Android).
- **The emulator reaches this Mac through adb:** `adb reverse tcp:<port> tcp:<port>` for the server, Supabase (54321) and Metro. Then `apps/mobile/.env.local` keeps its `localhost` addresses, the same as for iOS. Run it again after the emulator restarts.
- **The Metro port is part of an Android debug build** (`--port` when it was built). `LOCKWORDS_METRO` is for iOS only.
- **A twin file for a real platform difference:** `name.android.yaml` next to `name.yaml` (in `flows/` or `subflows/`) runs in its place on Android and never on iOS. A flow with only an `.android.yaml` file is Android only. Never change an iOS flow to make Android pass. Today's twins and why are listed at the top of each twin file.
- **Parked on Android only:** `e2e/quarantine.android.txt` (same format as `quarantine.txt`).
- **Twins today (V2, 2026-12-03):** `first-run` and `profile` (the widget texts say "home screen" on Android), the subflow `first-round` (a right quick-check answer leaves after 0.9 s, before Maestro on Android can check its green mark); `home-widget` is Android only; `practice-sentence` (2026-12-09: Android also lists the word card under the check, which has a picture, so "no picture" is checked inside `quick-check`). The V1 twins left with their V1 flows.
- **Videos:** `e2e/videos/android/<name>.mp4`.
- **`hideKeyboard` is the Back key on Android.** With the keyboard already closed, Back leaves the screen: from the Review tab it opens the first tab, from the first tab it leaves the app. So the runner makes every `hideKeyboard` of a flow run only while the keyboard is open (it looks for the keyboard's "Emoji button" key). Found with `new-words-decks`: Kai had already opened Review, the late Back went to New words again.
- **Maestro on Android also lists views that are hidden from screen readers.** A check that something hidden "is not visible" can fail there with a correct app. Two fixes so far: a hidden control has no name on Android until it shows (`nameWhenShown`, `src/platform/hidden-name.ts`: the Delete button of a word row); `word-card` has a twin without the "card under the top card" check.
- **A step takes about 3 seconds on Android** (1 on iOS). The slow-picture flows get a 75 second stand-in wait there (30 on iOS); `LOCKWORDS_SLOW_PICTURE_MS` still wins.
- **The first screen gets 60 seconds on Android** (15 on iOS): after a data wipe a debug build loads all its code from Metro again. The runner changes that one wait in its copy of the flows: the V1 text "I'm Kai, welcome to Lockwords" and V2's `"I.m Kai,.*"` in `subflows/intro-cards.yaml` (until 2026-12-03 only the V1 text matched, so V2 flows had 15 seconds and failed at a slow start).
- **Emulator setup that matters** (found 2026-11-25, `Pixel_9_Pro`, Android 16):
  - Start it with `-gpu host -feature -Vulkan`. With Vulkan on, every screenshot and video was plain white on this Mac.
  - Turn the mobile radio off and keep Wi-Fi: `adb shell cmd connectivity airplane-mode enable && adb shell svc wifi enable`. The emulator's signal bars jump between one and two bars, Maestro reads that as "the screen is still changing", and every tap waits longer.
  - Turn stylus handwriting off: `adb shell settings put secure stylus_handwriting_enabled 0`. In the middle of a long run the Google keyboard opened its "Try out your stylus" screen and no typed text reached the app any more (six flows failed at "Send", 2026-11-26).
  - The first letter Maestro types into an empty text box arrives as a capital on Android (the Google keyboard; auto-capitalization off does not help, and Maestro turns a turned-off keyboard back on at launch; 2026-12-09). Do not build a flow on a lowercase start.
  - Never read the screen with `adb shell uiautomator dump` while Maestro runs: both use Android's one automation service, and the running flow fails.
  - `clearKeychain` does nothing on Android, and is not needed: Android deletes an app's secure storage with its data.
- **Why a debug build drops the splash hand-over** (`apps/mobile/plugins/with-android-debug-splash.js`): without it Android left a start animation hanging on the app's window and every Maestro tap took 12 seconds.
- Not in CI: CI builds the Android app (job `android`), it does not run the flows on an emulator.

## Web (Playwright)
The web app is checked in real browsers by `e2e/web/` (added 2026-11-25; rewritten for V2/V3 on 2026-12-08). One flow, `first-run.spec.ts`, walks the whole app as a new learner: the welcome and the intro cards, onboarding, Kai's chat and the plan, the first round's tutorial, the round (keys, mouse swipes, Undo), its two quick checks (a right and a wrong answer, Go on), the Day 1 card (no commitment page since build 18; no widget card in a browser, #232), the next round (practice checks, Too easy), the card's Kai button (Enter sends, Shift+Enter is a new line), the Kai tab, voice, Profile, the Decks tab and a deck page. It runs in **Chromium, Firefox and WebKit (Safari's engine)** in a phone-size window.
- `wide.spec.ts`: a 1440 px window in the three engines: the 480 column of the welcome, the keys under the card, the side bar (Decks · Review · Kai), the Kai tab's 600 column and live Kai, a word deleted with the mouse on a deck page, a narrower window, reduced motion (Kai stands still). `touch.spec.ts`: Chrome on a Pixel with a touch screen: finger swipes (Got it, Hard, Too easy), a small move that is not a swipe, a quick check by tap, the 16 px text box, the home screen files. Projects: `chromium`, `firefox`, `webkit`, `wide-chromium`, `wide-firefox`, `wide-webkit`, `touch-chromium`.
- `edges.spec.ts`: what only a browser can do. A reload in onboarding, in the first round (it starts again with its tutorial) and on an open round (it is kept); an address that does not exist; fast keys (a quick check takes no arrow key); the card keys while another tab is open; the chat box growing; no connection on Decks and Review, and Try again; a deck that does not exist. Projects `edges-chromium` (phone-size) and `edges-webkit` (1440 px).
- The shared steps are in `helpers.ts`: `finishOnboarding` (to the first word card), `throughTutorial`, `onTop` (the word on the top card), `skipTo` and `playRound` (the phone's `next-card` and `play-round` subflows).
- Run: `npm run e2e:web` (all three), or `npm run e2e:web -- --project=firefox`. Add `--headed` to watch. About 8 minutes for all nine.
- It needs the local stack (`npm run dev:up`) with the stand-in AI, as Maestro does: start the server without `OPENAI_API_KEY` and `ANTHROPIC_API_KEY`.
- It builds the web app (`npm run build:web`) and serves the built files (`scripts/serve-web.mjs`), so it checks what would go online, not the dev server.
- First time on a Mac: `npx playwright install chromium firefox webkit`.
- A video for Hamid: `LOCKWORDS_WEB_VIDEO=1 npm run e2e:web -- --project=chromium` writes `e2e/videos/web/<test>/video.webm`.
- **It does not run in CI yet.** CI has no local Supabase for the guest login. Run it before a pull request that changes a shared screen, the chat parts, the round, or anything in `src/platform/`.
- Not covered: Safari's voice recording (WebKit under Playwright has no stand-in microphone) and a real phone's browser. Those are checked by hand.
- No simulator is needed, so it can run while Maestro runs.
