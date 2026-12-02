## 1. Server
- [x] 1.1 Tests first: the rules of a turn, the prompt, the stand-in, the route, the real call with a fake fetch.
- [x] 1.2 `POST /v1/kai/onboarding`: Kai's next question or "done" with the answers; the strongest model; a stand-in with no key.
- [x] 1.3 Kai's fixed lines for V2 (`src/kai/script.ts`), kept in step with the app's copy.

## 2. App
- [x] 2.1 Intro cards (4, dots, swipe or Next), card 4 moves in a loop.
- [x] 2.2 Goal with "Pass an exam", Which exam?, How many new words a day? (saves the profile). Interests and the chat-language question removed.
- [x] 2.3 The Kai chat: name, Kai's questions with tap options, the translation switch (on for Brand new and Beginner; options in one language).
- [x] 2.4 Making your plan (steps from the server), Your plan is ready (plan box), the plan pop-up, "Try again" on a failure.
- [x] 2.5 "Let's practice your first deck" opens the first round with `tutorial=1`. Trial and paywall are out of the flow; the widget how-to page stays reachable.

## 3. Check and docs
- [x] 3.1 Jest, server tests, typecheck, lint; one walk on the simulator against the local server.
- [x] 3.2 `docs/v2/contract.md` 8, `apps/mobile/CLAUDE.md`, `apps/server/CLAUDE.md`, `docs/roadmap.md`.

## Notes
- Not done: the Decks look in the plan pop-up. It shows a plain list of the plan's decks until stream C's `PlanView` is on `v2`; then `PlanList` in `src/onboarding/plan-sheet.tsx` is swapped for it.
- Not done: the intro cards and the app's own text in the learner's language for A0 and A1. The intro comes before the language and the level are known, and the translated text files are stream F2.
- Not done: the illustrations on intro cards 3 and 4 (the Figma pictures are not in the repo). The cards draw their pictures from shapes and icons.
- Not done: full tests, Maestro, Android, web (Hamid, 2026-12-02: after the whole V2 is on his iPhone). The Maestro flows that walk V1 onboarding (`e2e/subflows/finish-onboarding.yaml`) are not changed here.
