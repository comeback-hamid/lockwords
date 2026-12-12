# Design: Level that fits (b20-level-fit)

## Context

What the code does today (branch `v2`, 2026-12-12):

- **Level.** `levelCode` in `apps/server/src/plan/template.ts` is the plan's level. Brand new = A0. Else the word test's CEFR level wins, unless it is two or more levels *below* the pick; then the pick. A test far *above* the pick always wins. The pick has 5 options, A0 to B2 (`LEVEL_CODE` in `src/decks/band.ts`); the test gives A1 to C2. The profile saves both (`level`, `cefr`).
- **Not everything uses `levelCode`.** Kai's chat, the Kai tab and the opener read the raw test level (`profile.cefr` in `src/kai/chat.ts`, `src/kai/tab.ts`, `src/llm/kai-opener.ts`). Profile in the app shows the raw test level (`levelName` in `apps/mobile/src/profile/texts.ts`).
- **The estimate page** (`apps/mobile/src/app/onboarding/estimate.tsx`) shows "≈ N", "About level X" from the test. The request sends only the language and the ticked words.
- **Too easy / too hard.** Kai's level notice (`src/kai/notice.ts`) reads the last 20 real swipes on new words. 8 Too easy with at most 2 Hard = easy; 10 Hard = hard. Easy: Kai tells and the next 10 new words each get a harder word (`src/review/next-cards.ts`, `src/llm/next-words.ts`). Hard: Kai asks, and a yes makes the next 10 easier. Then Kai is quiet 7 days. The plan's decks never change from the notice (batch 0).
- **Hamid decided 2026-12-12** that this "next 10 cards for everyone" goes: the notice uses the per-deck check too (D12).
- **After the first round** nobody speaks: it has 10 new words, the notice needs 20. The app shows the Day 1 card, then reads Kai's message (`goOn` in `apps/mobile/src/app/(tabs)/review.tsx`) and opens the Kai tab when there is one (`useNoticeTalk`, `src/kai-tab/notice-talk.ts`).
- **Plan change machinery** (`src/kai/plan-change.ts`, `src/llm/change-plan.ts`): a `plan_changes` row, a background job, `applyChange` checks the answer, `judgeLevel` runs the level check on written decks, `save` refuses a deck that was started meanwhile, `keepPrepared` prepares again. The "What changed" card is drawn from the row's summary.
- **Models** (`src/plan/model.ts`): `JUDGE_MODEL` = Claude Fable (level checks), content through `askJson` (OpenAI astra, Fable as backup).

## Goals / Non-Goals

**Goals:** one level rule on the server, used everywhere; a Kai message after the first round; a per-deck check that changes only decks that do not fit; server first and old apps safe.

**Non-Goals:** changing the word test or its scoring; changing the 20-swipe notice (it only starts counting after the first round); changing started decks; new screens.

## Decisions

### D1. The level rule
Pick `p` (A0–B2), test `t` (A1–C2), on the scale A0 … C2.
- `|p − t| ≥ 2` → `p` moved one step toward `t`.
- `|p − t| ≤ 1` → `p`.
- Exception: pick Advanced (B2) and test C1 or C2 → C1.
- No test, or a test we cannot read → `p`. Brand new → A0.

**Why one apart keeps the pick:** the test is "within one level of the truth" (`docs/vocab-engine.md` 1.6), so one level apart is inside its error. People near a cut-off often get the level below. The learner chose, and the first-round check and the notice fix a wrong start within days. Simple to explain: "we move your level only when the test clearly disagrees".
**Why the Advanced exception:** Advanced is the top choice. A learner cannot pick C1, so a C1 test agrees with "Advanced". Without the exception a C1 learner who picked Advanced would get a B2 plan.
**Alternative:** one apart → the test (Hamid's rule, read literally, lands on the test). Not taken: it would undo the learner's choice for the most common case.

Table (pick → test → plan): B2·A2 → B1 · A1·B2 → A2 · A1·C1 → A2 · B1·A2 → B1 · B1·B2 → B1 · A2·A2 → A2 · B2·C1 → C1 · B2·C2 → C1 · B2·A1 → B1 (today: B2) · A2·none → A2.

### D2. One place for the level
`levelCode` stays the one function. Kai's chat, the Kai tab, the opener and `practiceOf` read it instead of the raw `profile.cefr`. The profile row keeps `cefr` = the test's level (V1 code and analytics read it).

### D3. What the learner sees of the level
- Estimate page: the test's number and "About level A2" stay (it is the test's honest answer). When `planLevel ≠ cefr`, one caption: "Your plan starts at B1, between the level you picked and this test."
- The app sends `level` (the pick) with the estimate request; the server answers `planLevel`. The app never computes the level (AGENTS.md: the server decides).
- Profile shows `planLevel`.
- Kai never names the level in the onboarding chat (as today).

### D4. When the first round is read
In the notice `check`, when the learner has 10 or more real swipes on new words and no first-round row, and one of these is true: the app asks for Kai's message (GET `/v1/kai/notice`; the app asks at the round end and on the Day 1 card), or the learner has answered 2 quick checks (the first round has exactly 2). So in practice both checks are in. Learners who already had 10 or more swipes when this ships get a closed first-round row from the migration (D7), so they are never read.

### D5. The sign
`signOf` on the 10 swipes, as today's notice does for a window of 10 (easy: ≥ 4 Too easy and ≤ 1 Hard; hard: ≥ 5 Hard; else fit). Quick checks are not in the sign: 2 checks say too little alone. They go to the judge.

### D6. Kai always speaks once after the first round, and only tells
Three messages: easy, fit (about right), hard. All are a tell, never a question. **Why tell, not ask, for hard:** the check only changes decks that do not fit, so there is nothing to refuse; a question right after onboarding is friction. The learner can still type to Kai.
- Easy and hard: one option, "Cool, I'll keep swiping 👍" (today's `noticeCool`, key `ok`).
- Fit (Hamid, 2026-12-12): two options, `ok` and `plan` ("Change my plan"). `plan` is sent by the app as the learner's text in Kai's chat with the message's id (today's typed-answer path, `typed` closes the row), so Kai's chat goes on exactly as after the menu item "Change my plan" (`asksHow` in `src/kai/abilities/plan.ts`). The option key `plan` is new and only sent to `flow=3` apps.

New Kai script lines in `src/kai/script.ts` (English; the script makes every language, as for the other notice lines; the app's own texts go through `t()`):
- `firstEasy` "These first words looked **easy** for you 😄 I'm checking your next decks. I'll only change the ones that don't fit."
- `firstHard` "Some of these first words were **hard** 💪 That's normal at the start. I'm checking your next decks, and I'll only make the ones that are too hard easier."
- `firstFit` "Congrats on your first practice! 🎉 The level of your cards looks right. If you have a question or want to change anything, I can help you change your plan."
- `noticePlanChange` "Change my plan"
- `fitKept` "Your other next decks already fit you." · `fitNone` "I checked your next decks. They already fit you."
- Changed text (D12): `noticeEasyNext` → "These words look **easy** for you 😄 I'm checking your next decks, and I'll only change the ones that don't fit." · `noticeHardNextAsk` → "Some of your words are **hard** right now. Shall I check your next decks and make the ones that are too hard easier?" · `noticeHardNextYes` → "Yes, please" · `noticeHardNextNo` stays "No, I like a challenge" · `noticeHardNextDone` → "OK! I'm checking your next decks now."
- `noticeChangedEasier` exists.

### D7. Storage: one notice row, one plan change row
- Migration: `kai_notices.about` text not null default `'swipes'` (`'swipes' | 'first_round'`); `kai_notices.kind` may be `'fit'`; `plan_changes.source` text not null default `'kai'` (`'kai' | 'notice' | 'first_round'`). The summary jsonb gets optional `easier: string[]` and `kept: number`. The migration adds a closed `first_round` row (kind `fit`) for every learner who already has 10 or more real swipes on new words, so they never get the read.
- A first-round row is one row through its life, so the "one live row" index holds: `open` (step 1, tell) → seen or `ok` → `changing` (step 2; the check still runs) or `ready` (done) or `closed` (fit) → seen → `closed`. Its `planChangeId` is set when it opens, because the check starts at once (D8), not after the tap.
- `countFrom` of the row = the time of the 10th swipe; `quietUntil` stays null. The notice's `since` already starts after `countFrom`, so the 20-swipe notice counts only later swipes (spec: "the same swipes never move the words twice").
- A notice row (about `swipes`) after D12: easy `open` (tell) → the check starts at once (`planChangeId` set) → seen or `ok` → `changing` → `ready` → seen → `closed` with 7 days quiet. Hard `open` (ask) → yes → `changing` … as above; no → `closed`, quiet. The state `watching` is no longer entered; rows watching when this ships finish as before.

### D8. The deck-fit check
- **Where:** `src/plan/fit.ts` (the job) and `src/llm/deck-fit.ts` (prompt, schema, fixture maker). It runs as a plan change with `source = 'first_round'` or `'notice'` through `runPlanChange`, with a `FitChanger` in place of the chat's `PlanChanger`. So `applyChange`, `judgeLevel`, `save` (refuses decks started meanwhile), `keepPrepared` and the card all work as for a Kai plan change.
- **Starts:** when the first-round row opens with sign easy or hard (not for fit); when a notice row opens with easy; when the learner says yes to a hard notice. Skipped (row goes `closed` after its tell, no card) when the learner's own plan change is working or the daily plan-change limit is reached.
- **Step 1, the judge:** one call, `JUDGE_MODEL` (Claude Fable), effort low, 60 s, one more try. Input as the spec says. Each deck is numbered; each word shown as `text · kind · band · rank`. The system text: content rules, plus "Judge each deck on its own. 10 words are a small sample; the first deck may be easy or hard by accident. Keep a deck that fits. Change a deck only when its own words clearly do not fit this learner."
- **Output shape:**
  ```json
  { "decks": [ { "deck": 2, "verdict": "keep | harder | easier | replace", "reason": "one sentence", "out": ["word to take out", "..."] } ] }
  ```
- **Code checks the answer:** unknown deck or word → left out; `keep` with words → keep; not `keep` with no word → keep; first 3 non-keep decks in plan order; first 5 words a deck.
- **Step 2, the words:** the content writer (`askJson`, astra then Fable), today's `editPrompt` with `drop` = the judge's words and the instruction built from verdict and reason (replace: "same level, these words do not fit: …"). Then `applyChange` and `judgeLevel` as today.
- **Summary:** harder → `harder`; easier → `easier` and also counted in `changed` (old apps show it as "decks with other words"); replace → `changed`; `kept` = decks seen − decks changed. All keep → the change is `done` with an empty summary (today `applyChange` throws "nothing changed": the fit changer allows it).
- **Cost:** one Fable call (about 4,000 tokens in, 5,000 with 20 swipes) plus at most one writer call for 3 decks. Once after the first round, then at most once per 7 days (the notice's quiet time).
- **The prompt's question to the judge** (Hamid's words, 2026-12-12): "The learner knows these words and this deck was easy. Are the other decks easy like this, fine, or do they need to be harder or easier?" Plus: "A few easy (or hard) words do not mean all words are. Do not make every deck harder. Change only what needs it, in either direction."

### D12. The 20-swipe notice uses the deck-fit check (Hamid, 2026-12-12)
- The sign, the 20-swipe window, the 14-day age limit and the 7-day quiet time stay.
- What it does changes: no more swapping the next 10 new words (`adjustNext`). It starts the deck-fit check with the window's 20 words as the data. Easy tells; hard asks, as today.
- **The current deck is not touched** (Hamid: started decks never). Its own unmet words keep their place; a Too easy swipe still brings a harder spare, as today. *Before:* the next 10 unmet words were swapped even inside the started deck.
- Code: `NoticeDeps.nextCards` becomes `deckFit`; `src/review/next-cards.ts`, `src/llm/next-words.ts`, the `next-cards` queue worker and `ReviewStore.nextNew/swapWord` (if nothing else uses them) are removed. Queued `next-cards` jobs expire (10 minutes). Their tests test a rule `docs/product.md` will no longer have; they are replaced by tests of the new rule and listed under `Tests replaced:` in the server PR (`docs/v2/README.md`).

### D9. API (all additive)
- `POST /v1/word-test/estimate`: body may carry `level`; answer may carry `planLevel`.
- `GET /v1/profile`: answer may carry `planLevel`.
- `GET /v1/kai/notice?flow=3`: `kind` may be `fit`; new optional `firstRound: true`; `planChanged` may carry `easier` and `kept`. `flow=2` and no flow: no `fit` rows; first-round easy/hard come as part `tell` with an `ok` option; the result as part `changed`. Flow 1 apps get no first-round rows.
- Options may carry the key `plan` (flow 3, fit only). The app never posts `plan` to `/reply`: it sends the option's text as the learner's text in Kai's chat with `noticeId`.
- `POST /v1/kai/notice/{id}/reply` with `ok` and `/seen` work on first-round rows like a tell. A yes to a hard notice now answers with `planChange: { id, state: "working" }` (the shape flow 2 apps read for step 2).

### D10. Lines of `docs/product.md` to change (after Hamid's yes, in the build PR; not in this PR)
- 7.1 onboarding step 4 (line 195): "The plan is made for the test's level. Round 3 … One level below is believed." → the D1 rule, the table's examples, and the estimate's new line.
- 7.2 "Too easy and too hard" (lines 157–160): add "After the first round Kai always says how the words felt (easy, about right, hard) and checks the next 6 decks one by one; only decks that do not fit change (at most 3, 5 words each)."
- 7.2 "Kai notices the level" (line 334): add "It counts only swipes after the first round; the first-round message starts no quiet time." Replace "the next 10 cards" there and in its Kai lines with "checks your next decks one by one and changes only the ones that do not fit".
- 7.2 "V3 batch 0: too easy / too hard changes only the next 10 cards" (line 333) and "Too easy and too hard" (lines 158–160): replaced by the per-deck check (D12): the plan's decks that are not started may change (at most 3, 5 words each); started decks never.
- 7.2 open list item 14 (line 624): the same.
- 7.2 Kai tab (line 243): the first-round message is one of Kai's messages; the card can say "Your other next decks already fit you."
- 7.3 Profile "You" (line 356): the level shown is the plan's level.
- Onboarding step 11 (line 202) / after the first round (line 120): after the Day 1 card the Kai tab opens with the first-round message.

### D11. `docs/vocab-engine.md` (Hamid said yes 2026-12-12; changed in this PR)
- 1.4 step 1: the self-rating now sets the plan level together with the test.
- 2.1: "The test result always wins over the self-rating." → the new rule; the old line kept in italics as history. `deckBand` (V1's deck maker, `src/decks/band.ts`) stays as it is: V2 plans use `levelCode`.
- 2.6 step 1: the new rule with the two examples; the old rule kept in italics.

## Risks / Trade-offs

- [A first round of 10 is noisy] → the judge sees every word with its own data, keeps decks that fit, and may change at most 3 decks and 5 words each; the 20-swipe notice stays as a later net.
- [The judge says "change" too often] → the eval: run `scripts/level-eval.ts` style cases (a lucky-easy first deck with fitting next decks must give all keep; a truly low plan must change). Bar: all-keep in the lucky case for 4 of 5 test learners.
- [A learner opens the Kai tab before the check ends] → the tell says "I'm checking"; the card comes as a second message with the dot, after the next round card.
- [Prepared decks get changed and their pictures are made again] → cost of up to 3 decks per check; same as a Kai plan change.
- [After the notice, the rest of the current deck stays too easy] → Too easy swipes swap in the deck's harder spares, as today; the next deck is checked.
- [Old apps] → only additive fields; `fit` rows never go to flow 1 or 2.

## Migration Plan

1. Server PR A (level): the level rule, Kai level readers, `planLevel` in the answers.
2. Server PR B (fit): migration (D7), the deck-fit job, the first-round read and messages, the notice on the check (D12). Old apps work; they get easy/hard first-round messages as tells.
3. App PR: estimate line, Profile level, `flow=3`, the fit message, the event fields, texts.
Rollback: server PR B sits behind `DECK_FIT` (env, on by default). Off = no first-round read and no level notice is made (nothing changes words); the level rule of PR A stays.

## Hamid decided (2026-12-12)

1. `docs/vocab-engine.md` changes to the new rule, in this PR (done, D11).
2. The 20-swipe notice judges decks one by one too, in this change (D12). "The first take may have been easy by accident; that does not mean all were easy."
3. Kai also speaks when the level fits, with a way to change the plan (D6).
