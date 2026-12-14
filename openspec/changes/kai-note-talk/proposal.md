# Proposal: Kai chat step 1, part B: the talk after the note

Approved by Hamid on 2026-12-14. His answers are in `kai-daily-note/proposal.md`, "Decided by Hamid".

Epic: **Kai chat (2026-12-14), step 1**. This is the second half. The first half is the change `kai-daily-note` (the note itself). **The design for both is `openspec/changes/kai-daily-note/design.md`, decisions D10 to D13.** Hamid's decisions for both halves are in one list, at the end of `kai-daily-note/proposal.md`.

Starts when PR A1 of `kai-daily-note` is merged.

## Why

Today every Kai line in the tab must end with a question, or get two filler buttons ("Tell me more", "Quiz me"). Kai sounds artificial, and the buttons do not fit what was just said. A talk has no end: Kai keeps asking. After a sentence with a mistake the only buttons are "Show me an example" and "Skip this word".

Hamid decided (2026-12-14): Kai's line need not end with a question. Under every Kai answer there are 2 or 3 tap options made for what was just said, the first one is the easiest, there is never a dead end, and after 3 or 4 turns Kai closes warmly. Making a sentence, with a kind correction, is one of the main things Kai is for.

## What Changes

- **Options are typed and built by the server.** Each option has a hidden kind (`example`, `sentence`, `gap`, `more`, `quiz`, `add`, `about`, `try_again`, `better_way`, `another_word`, `go_on`). The app still sends only the tapped text; the server knows the kind from Kai's last line. So old builds work.
- **Under a note:** first "Show me an example" (one tap, no typing, no model call: the sentence was written and checked with the note), then "Make a sentence with {word}" (from A2) or "Fill the gap" (A0, A1), then one more: an option about the learner, "+ Add {word}" when the note taught a new word, or "Quiz me on {word}".
- **Never a dead end, kept by the server.** Every Kai answer in the tab has 2 or 3 options. A line that ends with a question is no longer enough. An option that only says thanks or OK is dropped. Missing options are filled by what just happened, not always with the same two.
- **A good stop, kept by the server.** The server counts the learner's turns after the note. On turn 3 (turn 4 when a sentence still needs its fix) Kai answers and closes warmly with no question, and there is exactly one option: "Keep going".
- **Make a sentence, with kind corrections.** The judge stays (praise first, one short fix in bold). New next steps: after a fix "Try again" · "Show me a better way to say it" · "Another word"; after a good one "Show me a better way to say it" · "Another word". A sentence in the learner's own language is never taken as the made sentence.
- **"Quiz me" stays** as an option, answered by the server as today. Kai never starts a quiz itself.

**Stays as it is**
- The rule "a good sentence counts as a review": once a word a day, only a word that could be swiped today.
- The Make a sentence judge and its lines.
- The app's own questions ("Which word do you want to add?", "What should your deck be about?"): typed answers, no options.
- Leaving the chat for Practice or a plan change: no options.
- Talks that start from a card's Kai button or a level message: not counted for the stop.

## Not in this change

- **Step 2:** teaching and offering. "+ Add {word}" here only shows the word card that exists; Kai does not explain adding and does not offer decks.
- **Step 3:** the option kind you tap most goes first (taste memory), Kai remembers your typical mistakes, suggested questions, the "+" button, the Profile list.
- "Change one word" for A0 and A1 (only "Fill the gap" now).
- Any SRS change: "Fill the gap" and the chat quiz do not count as a review.

## Analytics events

- PostHog, changed: `kai_message_sent` gets `how` (`tap` or `typed`), `option_kind` (for a tap) and `turn` (the turn's number after the note).
- PostHog, new: `kai_sentence_judged` (`good`, `counted`), `kai_chat_closed` (`turns`), `kai_chat_went_on`.
- Server table `kai_events`, new names: `option_tapped` (`kind`), `sentence_judged` (`good`, `counted`), `chat_closed` (`turns`).
- No learner text and no Kai line is sent.

## Figma

No new frame. Options use the reply options that exist (Figma V2 "Kai tab" KT1 to KT4). The closing has one option, drawn like any other.

## Easy mode and other languages

Nothing for Easy mode. Other languages: about 10 new fixed Kai lines (option texts and 3 closing lines) are translated by the reviewed pipeline. An option that names the word keeps the word in the learned language. An option that is itself a word or a sentence to say (the 3 words of "Fill the gap") is never translated. With the translation switch off, options are only in the learned language.

## Capabilities

### New Capabilities
- None.

### Modified Capabilities
- `kai/server`: the options of a Kai tab answer, the stop, the sentence follow-ups, the counting.
- `kai/mobile`: the events of a turn; a closing with one option.

## Impact

- Server: `src/kai/tab.ts` (`ending`, `turn`, `judge`), new `src/kai/options.ts` (pure: the option kinds and the fill rules) and `src/kai/stop.ts` (pure: when to close), `src/kai/abilities/plan.ts` (`Choice` gets an optional `kind`), `src/llm/kai-chat.ts` (the prompt: no forced question, the closing), `src/kai/script.ts` (about 10 new lines), one add-only column (`kai_openers.turns`), `openapi.json`, `scripts/kai-eval/lib.ts`.
- App: `src/api/client.ts`, `src/analytics/events.ts`, `src/app/(tabs)/kai.tsx` (only the event fields).
- Docs: `docs/product.md` 7.3a, `docs/v2/contract.md` 13b, 13e, 13f, `docs/events.md`, `docs/roadmap.md`.
- Cost: lower per talk than today for the first taps (the example, the gap, the quiz and the add card need no model call). More turns per chat are the goal, and each model turn costs what it costs today.
