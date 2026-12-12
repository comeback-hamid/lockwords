# Proposal: Level that fits (b20-level-fit)

Epic (`docs/roadmap.md`): V2, Join → V3 feedback, build 20 ("level that fits").

## Why

Two things make a learner's words fit badly today.

1. **The level pick.** When the learner's own pick and our word test differ, the code uses the test, unless the test is two or more levels *below* the pick (then the pick). So "Advanced" + a test of A2 gives a B2 plan, and "Beginner" + a test of B2 gives a B2 plan. Both jump too far. Hamid wants the learner's pick, moved one level toward the test.
2. **The first round says nothing.** Kai only speaks about the level after 20 swipes on new words. The first round has 10. So after the first round Kai never says how the words felt. And when Kai does speak, the answer is the same for every card: "make the next 10 cards harder" (or easier). A first deck that was easy by accident can then make words harder that already fit.

## What Changes

- **One level rule, on the server** (`levelCode`). Pick and test two or more levels apart: the pick, moved one level toward the test. One level apart: the pick stays. Same level: that level. "Advanced" with a test of C1 or C2: C1. No test: the pick. "Brand new": A0. Every server place that needs the learner's level uses this one rule (the plan, the level check, quick checks, Kai's voice).
- **The learner sees it.** The estimate page keeps the test's number and "About level A2". When the plan's level is not the test's level, one line under it says where the plan starts. Profile shows the plan's level.
- **Kai speaks after the first round, every time.** After the learner's first round (10 new words and their 2 quick checks), before the next round, Kai's message (the talk in the Kai tab, as today) says one of three things: the words felt **easy**, **about right**, or **hard**, from what the learner did.
- **The deck-fit check (no over-reaction).** When the first round was easy or hard, the server does **not** make every deck harder or easier. One Claude Fable call reads all the data together (the first round's swipes and quick checks per word, each word's level, each deck's level, the word test) and judges each of the next decks **on its own**: keep, harder, easier, or replace a few words, with a reason. Only decks that do not fit change. Limits: the next 6 decks that are not started, at most 3 of them change, at most 5 words a deck, once per learner.
- **The learner is told** with the plan change card that exists today ("What changed"), with one new line: "Your other next decks already fit you."
- **Server first.** The server part is its own PR. Old app builds keep working: they get the easy and hard messages as a "tell" message and the card as today; only the "about right" message and the new estimate line need the new app.
- **Not changed:** the 20-swipe notice and its "next 10 cards" (it starts counting after the first round), the word test and its scoring, the deck band texts.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `onboarding/server`: the level rule (pick vs test) and the plan level in the estimate and profile answers.
- `onboarding/mobile`: the estimate page line and the level shown in Profile.
- `kai/server`: Kai's first-round message (easy, about right, hard), its states, and how old apps get it.
- `kai/mobile`: the "about right" message and the first-round talk in the Kai tab.
- `decks/server`: the deck-fit check after the first round (data, model, output, limits, what may change).

## Out of scope

Other parallel changes own these: the minutes goal, tab renames (#359), animations (#358), language guessing. Also out: the 20-swipe notice rules, the word test's pages and scoring, template files, Android and web looks.

## Analytics

- `kai_notice_shown` gets two fields: `kind` (`easy` | `hard` | `fit`) and `first_round` (true or false).
- `profile_saved` gets `plan_level` (the level the plan uses).
- No new app event. The server writes one log line per deck-fit check (decks seen, kept, harder, easier, replaced, time, model). No learner text in it. A failed check goes through `logFailure` as other jobs do.

## Figma frames

- O7 Your estimate: https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=37-1870 (one new line under the level pill).
- KN1 / KN2 / KN3 Kai's message as a talk in the Kai tab: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6134-1364 (new lines only; same look).
- P1 Profile: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6017-4 (the level shown is the plan's level; same look).

No new screen. The estimate line uses the existing caption style.

## Easy mode and other languages

- **Easy mode:** nothing changes.
- **Other languages:** the same rule and the same check. For English only, each word also carries its frequency rank (the list the level check already has). Kai's new lines go into the Kai script for every language, like the other notice lines.

## Impact

- Server: `src/plan/template.ts` (`levelCode`), `src/kai/notice.ts`, `notice-store.ts`, `notice-routes.ts`, new `src/plan/fit.ts` (the check) and `src/llm/deck-fit.ts` (the prompt), `src/kai/plan-change.ts` (a change with a source), `src/routes/word-test.ts` and the profile view (optional `planLevel`), Kai's level readers (`src/kai/chat.ts`, `src/kai/tab.ts`, `src/llm/kai-opener.ts`), the Kai script lines. One migration: `kai_notices.about`, `plan_changes.source`.
- App: `src/app/onboarding/estimate.tsx`, `src/profile/texts.ts`, `src/review/kai-notice.ts` (asks with `flow=3`), `src/kai-tab/notice-talk.ts`, texts in every language.
- API: only optional fields and one new query value. Nothing old is removed.
- Docs: `docs/product.md` (listed in design.md, changed when Hamid says yes), `docs/vocab-engine.md` 2.1 and 2.6 (a question for Hamid).
