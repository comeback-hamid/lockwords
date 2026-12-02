## Why
V2 gives the learner a plan for their next 1,000 words. Onboarding must lead to that plan, not to one first deck. Hamid approved the V2 screens on 2026-12-02. This is stream E of `docs/v2/README.md` (`docs/product.md` 7.1, 7.3, 7.6; Figma O0a to O11).

## What Changes
- **Four intro cards** open the app: Kai says welcome, your words on your lock screen, decks made for you, review by swiping (a flashcard that moves in a loop). They replace O0 Hello and O2 Welcome.
- **Goal** gets the row "Pass an exam", which leads to **Which exam?** (IELTS, TOEFL, GRE, Cambridge, Other).
- **New page "How many new words a day?"** (5, 10 or 15). It saves the profile.
- **Removed:** the interests page, the chat-language question, the first deck in the chat (deck card, Generate, pictures wait), and after the first round the trial reminder and the paywall. The paywall and trial files stay in the repo, in no flow.
- **The Kai chat:** the name, then 2 to 4 short questions that Kai (the strongest model) chooses from the goal. Kai speaks the language being learned; the translation switch starts on for Brand new and Beginner. New server route `POST /v1/kai/onboarding` (one turn).
- **Making your plan** (a box with the server's steps), **Your plan is ready** (the plan box), **the plan pop-up**, then the first round opens with the tutorial flag.
- A plan that cannot be made shows a kind line and "Try again".

Out of scope: the first-round tutorial and Review home (stream D), the Decks look of the pop-up (`PlanView`, stream C), translated app text (stream F2).

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `onboarding/mobile`: the flow above.
- `onboarding/server`: Kai's onboarding questions.

## Impact
- App: `src/app/onboarding/` (new `intro`, `exam`, `words-a-day`; `kai` built again; `hello`, `welcome`, `interests` removed), `src/onboarding/`, `src/components/chat/` (`PlanSteps`, `PlanBox`, `useTranslation` with a start value), `src/app/intro/hard-words.tsx` (now the widget how-to page), `api/client.ts` (four calls), text keys.
- Server: new `src/kai/onboarding.ts`, `onboarding-claude.ts`, `onboarding-routes.ts`; `src/kai/script.ts` (Kai's fixed lines for V2); two lines in `app.ts` and `index.ts`. No table changes.
- AI cost: 3 to 5 short calls to the strongest model per new learner.
