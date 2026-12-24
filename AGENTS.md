# Lockwords: rules for every agent

Lockwords is a minimal flashcard app for any language: personal decks made by chatting with Kai, fast-swipe review (spaced repetition), hard words on the lock screen, and Use it. v1 tabs: New words · Review · Progress. Speak comes after v1.
**V2 is being built on the branch `v2`** (a plan for the next 1,000 words; tabs My plan · Practice · Kai since build 20). On that branch read `docs/v2/README.md` first: it changes the branch rule and, by Hamid's words of 2026-12-02, the approval steps until the whole V2 is on his iPhone.
Hamid decides **what** to build and what **done** means. Agents build, test and check. Fatima keeps the code clean.

## Read first
1. `docs/product.md`: what is decided (wins over every other doc except Figma).
2. `docs/screens.md`: every Figma screen with a link. **Figma wins** over all docs.
3. `docs/dev-guide.html`: the full way we build (stack, loop, tests, ship).
4. `docs/roadmap.md`: what we build next.
5. `docs/vocab-engine.md`: **the rule for every word we show.** How the word test picks words, how it scores what a learner knows, and how a deck picks words for a level. Read it before touching the word test, the estimate, or deck making. Never invent another method.
6. `docs/parallel-work.md`: **how many sessions work at once.** Read it before you start, every session.
7. The app's own `CLAUDE.md` (`apps/mobile/`, `apps/server/`) for commands and layers.

## Repo map
```
apps/mobile/   Expo app (iOS first) + widget (later, via config plugin)
apps/server/   Hono + Drizzle + Zod + pg-boss. Owns SRS and all AI calls.
docs/          product, screens, design, architecture, roadmap, events, clean-code, tech-debt
openspec/      specs/<domain>/... (truth after archive), changes/ (work in progress)
e2e/           Maestro flows (one area tag each) + videos; e2e/web/ = the web app in real browsers (Playwright)
.githooks/     pre-commit: rebuilds docs/roadmap.html and docs/product.html
```

## How every change goes (Hamid, 2026-11-30)
This is the only testing and approval rule. Hamid gets it on his phone first. Full tests come after. One change = one branch = one PR.

0. **New feature only:** `/opsx:explore` (optional) → `/opsx:propose` → push → **draft PR** → **Hamid approves the spec.** No code before this. Tiny changes and fixes skip OpenSpec. More than ~10 tasks in a change → split it.
1. **Build:** failing tests first, then code until green (`/opsx:apply` for a feature).
2. **Quick check, aim for 10 minutes at most:** unit and component tests, typecheck and lint of each app you touched, and one look on the simulator. No Maestro pass here.
3. **Deliver:** install a Release build on Hamid's iPhone as soon as the quick check passes. Then send the same code to TestFlight for everyone: `npm run ios:testflight`, and add the build to the `Testers` group (`docs/testflight.md`). The upload never delays the iPhone.
4. **Video 1:** record only the changed screens on the simulator (`xcrun simctl io <udid> recordVideo e2e/videos/<change>-1.mp4`, or run the change's own Maestro flow alone) and send it to him in the chat. The video never delays step 3.
5. **First yes:** Hamid says yes, or asks for changes (back to 1). No full tests before this yes.
6. **Full tests, same branch:** all Jest and server tests, the Maestro flows of the changed areas on iOS and on Android (all flows when shared code changed), the browser tests (`npm run e2e:web`), and for a feature a fresh verifier agent (`/opsx:verify`, `/code-review`). Fix what fails. Fix only what acts differently on a platform; never build the change again. This step may run in another session while Hamid sends the next change. If he changes his mind, stop the run and go back to 1.
7. **Video 2 and a short report**, made after the full tests: what passed, what was fixed, and `Skipped:` (3 lines at most). If nothing in the app changed, the first line says "No change since video 1". If a fix changed the app, install on his iPhone again and send a new TestFlight build to everyone.
8. **Second yes** → `/opsx:archive` as the last commit → squash merge when CI is green → deliver everywhere: the server deploys by itself, a Release build on his iPhone, a new Android APK on lockwords.io (raise `android.versionCode`, then `npm run android:publish`; Hamid, 2026-12-14: "always keep the apk updated on the website"; a JavaScript-only change reaches the APK as an over-the-air update instead), the web deploy.

- **Nothing is dropped, only later.** On a day with app or server merges, one full pass of all Maestro flows (iOS and Android) and the browser tests runs on `main` when the Mac is free (overnight is fine). Failures are fixed before new work.
- **New server code:** iPhone and TestFlight builds talk to the live server. So the server part goes first, as its own small PR that old app versions keep working with (see "Server only"). Then build the app part.
- **Server only:** nothing to see, so a short written result (the request and the answer from the local server) replaces the videos. All server tests and CI green, one yes, merge. Its screen tests run in the full pass above.
- **Docs only** (text files only: no app, server, test, script or settings file): the app is unchanged, so there is nothing to record or screen-test. CI still runs. One yes to merge.
- **Time:** aim to have a small fix on Hamid's iPhone within 30 minutes, with video 1 about 10 minutes later. If it will take longer, say why.
- **Before an App Store release:** one full pass of all flows on `main`, green.
- Only Hamid's own words in a request can skip an approval or a step. Every skipped step is named under `Skipped:`.

## Always
- Tests first: write the test, run it, see it fail for the expected reason, then build.
- Run the checks yourself and report the output. Never ask a human to run them. The checks say "done", not you.
- Planning is not permission to build. Stop after the proposal.
- "(open)" or "Not decided yet" means ask Hamid. Never invent an answer.
- Check the docs for our Expo SDK (58): https://docs.expo.dev/versions/v58.0.0/ and https://docs.expo.dev/llms.txt. Not memory.
- `npx expo install <pkg>` in `apps/mobile`, never `npm install <pkg>` there.
- Colors, type and sizes come from `apps/mobile/src/theme/theme.ts`. No raw values in screens.
- Plain English in docs and specs. Short sentences.
- **Figma and `docs/product.md` are the single source of truth** (Hamid, 2026-11-25). When Hamid changes a rule, the same PR changes `docs/product.md` (and the spec). When he changes a look, the same work changes the Figma file. Decide yourself which it is, and say in the PR what you changed. A pure bug fix (the code did not match them) needs no change there.
- **Every text change ships translated.** A change that adds, changes or removes even one button, label or line (app text or Kai's fixed lines) runs `npm run i18n:translate` (approved languages get the reviewed pipeline, the others the old one) and commits the language files and `docs/app-texts.csv` in the same PR. The test `app-texts-csv` fails when the table is out of date.
- Keep `docs/roadmap.md` true, in every session: the PR that finishes, starts or drops work also updates its status rows, "Where we are", "Merged so far" and the "Last updated" line. Read it at the start of a session; if it is behind `git log`, fix it first.
- Fix what you can now. `docs/tech-debt.md` is only for work blocked on Hamid (an account, a key, a design, a decision), and says which.
- A skipped part is written in `tasks.md` as "Not done: <what>, <why>". No silent gaps.
- Better idea than this file or the dev guide? Tell Hamid what and why, then wait for his OK. Never change the plan quietly.
- Skip every `picomatch` security warning (Hamid, 2026-11-17) and every `domutils` one (Hamid, 2026-12-24; not in the built app, see `scripts/audit.mjs`). The security check is `npm run audit`, which skips both; never run plain `npm audit` as a gate, and never "fix" it with `npm audit fix --force`. Any other high or critical warning still blocks.
- Add a line to this file only when an agent makes the same mistake twice.

## Never
- Edit or delete an existing test to make it pass. If it looks wrong, stop and ask.
- Commit secrets, `.env` files or `*.p8` keys. Log tokens, emails or secrets. Store tokens only in secure storage.
- Push to `main` or force-push.
- Edit `ios/`, `android/` (generated) or `openspec/changes/archive/`.
- Add a package without saying why. A native package needs a new dev build.
- Invent API shapes. They follow the server's OpenAPI document.
- Re-build SRS rules in the app. The server decides.
- Use Anthropic's "Clawd". Kai is our own character.

## Words (one name per thing)
Code says → users see. Never mix them.

| Code | User sees |
|---|---|
| `card` | word |
| `deck` | deck |
| `review` (the tab, route `/review`) | Practice (build 20; was Review) |
| `practice` (practice items in a round, `PracticeButton`) | practice |
| `kai` | Kai |
| `stage` (0 = new, 1–5) | plant stage: seed, sprout, young plant, bud, flower, full bloom (V3; no level squares) |
| new card swiped / reviewed | planted / watered (V3) |
| `known` (swiped up) | Too easy (V2; the word is replaced) |
| `useIt` | Make a sentence (V2) |
| `plan`, `decks` (the tab, route `/decks`) | My plan (build 20; was Decks) |
| `check` (quick check) | a test card in the round |
| `talk` (Speak session) | talk |
| `wordBank` | My words |

(open) Fatima confirms this list.

## Git
- Branches: `feature/<name>`, `fix/<name>`, `refactor/<name>`, `clean-code/<name>`, `docs/<name>`. Always from a fresh `origin/main`.
- PR titles: `<emoji> <Name>` (feature), `🔧 Fix | <emoji> <Name>`, `🚧 Refactor | …`, `🧹 Clean Code | …`, `🗂️ Docs | …`.
- Commits: `feat:` `fix:` `test:` `docs:` `refactor:`. Squash merge only. Never merge red.

## Parallel work (many sessions at once)
Full rules and the conflict guide: `docs/parallel-work.md`. The short form:
- One session = one worktree = one branch = one PR. Never use another session's folder or branch.
- Split by area. A session owns its screens, routes, tests and e2e flow. No two sessions own the same file.
- Shared parts (a table, an endpoint, a chat part, the tab layout, theme) go first in a small PR of their own.
- Small PRs, merged often. Start from a fresh `origin/main`; merge `origin/main` again before the PR and run every check again.
- Generated files (`openapi.json`, `schema.ts`, `docs/*.html`) are made again, never merged by hand. A clashing migration is made again on top of main.
- Maestro: one run per simulator at a time. Use your own `MAESTRO_DEVICE` and Metro port, or take turns.
- Two sessions disagree on how something works → stop and ask Hamid.
- Starting another session? Its brief names its area, the files it owns, and links `docs/parallel-work.md`.

## Network note (Iran, VPN off, tested 2026-11-16)
Blocked: Firebase, Expo push, Anthropic API, GitHub API. Working: Supabase, RevenueCat, PostHog, EAS Update.
npm can time out: retry with `--fetch-retries=6 --fetch-timeout=600000`.
