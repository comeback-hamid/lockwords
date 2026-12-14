# Lockwords V2: how we build it

V2 changes the core of the app. Before: the learner makes decks with Kai. Now: **we give the learner a plan for their next 1,000 words** (about 40 decks), made for them by the model (until 2026-12-08: from a template, tailored to them). Tabs become **Decks · Review · Profile**.

**Every V2 session reads this file first.** Then `docs/product.md` (already V2 on this branch), `docs/v2/contract.md`, `docs/v2/behavior.md`, and `docs/parallel-work.md`.

- **Figma (V2):** https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW · screens are listed at the top of `docs/screens.md`. The V1 file (`HSABWihDUDlsVz85aixHiT`) is the live app. Never change it.
- **Pictures of every V2 screen** (Hamid approved them 2026-12-02): `~/research/lockscreen-words/v2-design-2026-12-02/` on Hamid's Mac.

## The branch rule
- All V2 work goes to the branch **`v2`**, not `main`. `main` stays the live V1 app until Hamid approves the whole V2.
- Make your worktree from it: `git worktree add ../lockwords-v2-<name> -b feature/v2-<name> origin/v2`.
- Open your PR **into `v2`** (`gh pr create --base v2`). Merge `origin/v2` into your branch before the PR and run the checks again.
- Never push to `main` or to `v2` directly. Never force-push.

## What Hamid decided about the process (2026-12-02, his words)
> "Just develop for iOS right now. Try to do the comprehensive test after you give me a final version, not after each wave. I want to have an integration of all waves, and if I get approval, you can just run the comprehensive tests."
> "Go ahead. If you have any question, ask me. I prefer you gather questions together, so you less see me as a bottleneck."

So, for V2 only, until the integrated build is in his hand:
- **iOS only.** Do not build or test Android or the web. Do not break them on purpose, but do not fix them either.
- **Quick check only** per PR: unit and component tests, typecheck and lint of each app you touched, and one look on the simulator. No Maestro pass. No video per PR.
- **Write a short OpenSpec change** (`/opsx:propose`) for your stream, then build it in the same PR. Do not wait for a spec approval: the approved Figma screens and `docs/product.md` are the spec.
- **Merge into `v2` when CI is green.** Hamid's yes comes once, on the integrated build of all waves on his iPhone.
- **Do not ask Hamid questions one by one.** Decide small things yourself and write them under `Decided:` in your PR. A question only he can answer goes to the session that started you, in one message, and you keep working on everything else.
- Skipped, by his words: per-PR iPhone install, per-PR videos, Maestro per PR, Android, web, TestFlight uploads. They all come back after his approval of the integrated build.
- Existing tests that V2 makes untrue (for example a test that says the third tab is Progress): the rule "never edit a test to make it pass" still holds for bugs. A test that checks a V1 rule that `docs/product.md` no longer has is replaced by a test of the new rule, in the same PR, and the PR lists every such test under `Tests replaced:` with the rule that changed.

## Decisions for the build (made by the lead session, Hamid left them open)
- **Models:** the strongest Claude and OpenAI models. Templates are written by Claude (`claude-fable-5-2`) and judged by a second Claude call and an OpenAI model. No Gemini or Grok for now.
- **Word content (Hamid, 2026-12-07):** OpenAI `gpt-6.2-astra` writes the plan, the decks, the cards, the quick checks and the plan's texts when the server has `OPENAI_API_KEY`; Claude Fable is the backup when OpenAI fails (Hamid, 2026-12-08: the strongest models only, never Sonnet or Haiku for content; the word test and the V1 deck maker too); Claude Fable does the level check. Kai's live chat turns stay on the faster Claude models. One place: `askJson` in `apps/server/src/plan/model.ts`. Why: `docs/content-recipe.md`.
- **Per-learner content, no shared word copy yet.** Each learner's decks hold their own meanings, pictures and quick checks. A shared copy per word comes after launch. Keep the code that makes a card's content in one place, so that step is easy later.
- **Every plan is made live** (Hamid, 2026-12-08, after the blind test in `docs/v2/template-vs-live-2026-12-08.md`): the model makes the plan for each learner, in every language, behind the same plan screens. The 9 English templates stay in the repo; only the stand-in server (no AI key) still uses them.
- **Free and Pro (Hamid, 2026-12-14; was "Everything is free"):** free = 4 practice minutes a day (the widget stays free for now); trial and Pro = everything (`docs/product.md` 9, `openspec/changes/free-limits`). The server switch `FREE_LIMITS` stays `off` until the paywall can sell.

## Waves and streams
One stream = one session = one worktree = one PR into `v2`. A stream owns its folders. Nobody edits another stream's files.

### Wave 1 (start after this spec PR is merged)
| Stream | Builds | Owns |
|---|---|---|
| **A. Templates** | The template agent: writes a plan skeleton (deck names + word lists) for one journey, judges it with two models, fixes it, saves it. Makes the first 9 English templates. | `apps/server/src/templates/`, `apps/server/scripts/templates-*.ts`, `apps/server/templates/*.json` |
| **B1. Plan and decks** | Tables and routes for the learner's plan. Picks a template, tailors it, keeps the next two decks prepared (meanings, examples, pictures, quick checks) with background jobs. Deck page data. | `apps/server/src/plan/`, `apps/server/src/db/plan*.ts`, `apps/server/src/llm/tailor-plan.ts`, `apps/server/src/llm/quick-checks.ts`, new migrations |
| **F1. App text groundwork** | Every button and label of the app comes from one text file with keys, in English. A tiny `t('key')` helper. No translation yet. | `apps/mobile/src/i18n/`, plus the small edit of each screen that swaps a literal for a key |
| **G. Word voice** | The word's sound is made once on the server with a good voice and kept. The app plays the file. | `apps/server/src/voice/`, `apps/mobile/src/review/speak.ts` |

F1 touches every screen, so it merges **before** Wave 2 starts. Wave 2 streams write all new text through `t()`.

### Wave 2 (start after B1 and F1 are merged)
| Stream | Builds | Owns |
|---|---|---|
| **B2. Review rules** | Got it / Hard / Too easy with the spare word, new words per day, "Learn 5 more", which cards are quick checks, quick-check answers. | `apps/server/src/review/` (new), the swipe and round routes |
| **C. Decks and Profile** | Tab bar Decks · Review · Profile. Decks tab (plan band, gray strip, rows, edit mode), deck page, word card pop-up, Kai button. Profile with the memory diagram, log in page. Removes Progress. | `apps/mobile/src/app/(tabs)/`, `apps/mobile/src/decks/`, `apps/mobile/src/profile/`, `apps/mobile/src/app/deck/` |
| **D. Review** | New swipe names and stamps, quick-check cards, Review home, widget setup card, Undo button place, "Make a sentence" name. | `apps/mobile/src/review/`, `apps/mobile/src/app/review/`, `apps/mobile/src/app/use-it/` |
| **E. Onboarding** | Intro cards, exam question, words a day, the new Kai chat, plan box and pop-up, the first-round tutorial. Removes interests, chat language, trial, paywall. | `apps/mobile/src/app/onboarding/`, `apps/mobile/src/onboarding/`, `apps/mobile/src/app/intro/`, `apps/server/src/kai/onboarding*.ts` |

### Wave 3
| Stream | Builds |
|---|---|
| **H. Kai changes the plan** | The chat behind the Kai button: change my plan, own deck, add a word, question. Server ability + app screen. |
| **F2. Translations** | All app text into 20 languages, made once with the strongest model and kept in the repo. On for A0 and A1 by default, a switch in Profile for everyone. Right-aligned text for Persian and Arabic. |
| **Join** | Everything on Hamid's iPhone. Then his changes. Then, when he says so, the full tests at night, Android and the web. |

## Shared files in V2
- `apps/server/src/db/schema.ts` and `drizzle/`: B1 adds the plan tables first. B2 and G add theirs after B1 is merged, on top.
- `apps/server/src/app.ts`, `apps/mobile/src/api/client.ts`: add your lines only.
- `apps/mobile/src/components/chat/`: stream E owns it in Wave 2. H uses it as it is.
- `apps/mobile/src/app/(tabs)/_layout.tsx`: stream C only.
- `apps/mobile/src/theme/theme.ts`: nobody changes tokens in V2. The look is the V1 look.
- `openapi.json`, `schema.ts`: made again, never merged by hand.

## Local setup reminders
- Your own dev database and port (`docs/parallel-work.md`).
- Start local servers with `env -u OPENAI_API_KEY -u ANTHROPIC_API_KEY` unless your stream needs the real AI. Stream A and B1 need it for their own scripts: take the keys from `~/.config/lockwords/secrets.env`, never print them, and say in the PR what a full run costs.
- Two simulators at most on this Mac. Take turns.
