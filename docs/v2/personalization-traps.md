# Personalization traps in a learner's plan

Asked by Hamid on 2026-12-13. His cousin is A1 and has just started a university degree in electrical power
engineering. He asked for words of his major, and his plan began with things like "light bulb". Hamid's words: "At A0,
A1, A2 you have to give them the same template for all users at that level. Personalization has more meaning for
higher levels."

## The rule, by level
**Changed by Hamid on 2026-12-23** ("personalization backfires … you always have to keep 60% of the decks generic"). A
theme deck is now every deck made for what the learner told us, their main goal too. At every level at most 40% are theme
decks, at every point of the plan (C: `placeCore`). A0: none. A1 and up: the first deck is made for the learner; at A1
to B1 the core block follows it. This replaces "a theme deck is never first" below and "personalization leads" from B2.
The first deck at A1 gets the judge while the plan is made (J). The text below is the rule of 2026-12-13.

- **A0–A2: a teacher's core syllabus.** Every learner at the level gets the same core topics, in the same order
  (greetings, numbers, family, food, home, daily routine, …). The list is `SYLLABUS` in
  `apps/server/src/plan/syllabus.ts`, taken from the order of our own judged English templates. The learner's theme
  (job, field of study, hobby, exam, trip) is only a light flavour: at most 2 (A0), 3 (A1) or 5 (A2) theme decks in a
  plan of about 40, never before the core block, made of everyday words only.
- **B1: core first, then the theme grows.** 4 core decks first (experiences, plans, opinions, problems), then up to 16
  theme decks in plain work or study words.
- **B2 and up: personalization leads.** The first 2 decks follow what the learner typed, as before.

## The traps
Each line: what goes wrong → the rule that stops it (P = prompt, C = code check, J = judge).

1. **A technical major at A1** ("power engineering") → deck 1 is "voltage, circuit, light bulb", useless words the
   learner cannot say a sentence with. → Deck 1 is always a core topic (P, C: a deck tagged as a theme never sits
   before the core block). The major is a late theme deck of everyday words ("university", "class", "engineer",
   "electricity") (P). Rare single English words in a theme deck at A0–A2 are swapped for spares (C: not among the
   8,000 most common forms). The judge lists words of experts as theme traps and swaps them (J).
2. **A0 + a trip** ("Japan: Shinkansen, temples") → no hello, no numbers, no "I don't understand". → The core syllabus
   comes first for every A0 learner (P, C). The trip picks which everyday decks come after the core block.
3. **An exam goal at A1** (IELTS band 6) → "band score, essay task, coherence" before basics. → Exam words are a late
   theme deck of plain words ("test", "question", "write", "because") (P, J).
4. **A near target date** ("in 2 months") → the writer skips basics to "save time". → A date never skips the core
   syllabus (P); the order is checked in code (C).
5. **A hobby crowds out function words** (guitar: "chord, amp, pedal") → the learner can name gear but cannot say
   "I like…" or "Can you…?". → At most a few theme decks (C: `themeMax`); a theme deck still uses everyday words (P);
   gear words are theme traps (J).
6. **Occupation words that are rare or B2+** (ICU nurse: "Intensivstation", "den Blutdruck messen" at A2) → hard words
   look right "because of the topic". → A topic never makes a hard word right (content rules, already there); the
   teacher judge flags trade words and swaps them for everyday ones (J).
7. **The first deck is only about the theme** (Kai's chat answers shape deck 1) → the learner's first 10 words are
   jargon. → At A0–B1 the deck written from Kai's answers says which core topic it is. A core topic ("ordering
   coffee" = food and drink) may lead; a theme deck goes after the core block, never first (C, `applyTailoring`).
8. **Core words change by learner** (the job leaks into "My family" or "At home") → two A1 learners get different basics.
   → The words of a core deck are written without the learner's job, goal or chat answers (P: `coreLines`).
9. **Jargon that does not translate or draw** ("transformer", "busbar") → bad translations, bad pictures, no example a
   beginner can read. → Theme decks hold words a beginner can learn with a picture and a translation (P, J).
10. **Religious, political or culture-only topics** in the core block → a mismatch for many learners. → Core decks are
    neutral; such a topic comes only when the learner asked, and then as a late theme deck (P).
11. **Kai's chat answers in the learner's own language** (Persian: «کلمات برنامه نویسی») → misread, or taken as a
    request for jargon. → The writer reads them by meaning (P); they are still only a flavour (P, C).
12. **Theme spread over every deck** (each core deck gets one or two job words) → basics slowly crowd out. → Core decks
    are written without the theme (P: `coreLines`), and the judge checks decks 1 to 3 as a teacher (J).
13. **Theme decks pile up** (the writer tags 10 decks for the major at A1) → the plan is half jargon. → Theme decks past
    `themeMax` are left out (C).

14. **The level judge makes core words rarer** (found by the eval: A2 German "morgens", "heißen" swapped as too easy for
    "plaudern", "der Smalltalk") → the core block loses its everyday words. → From A0 to A2 the judge's too-easy list
    is not used; only the frequency floor (English, A2: the 300 most common forms) can call a word too easy (C, J).

15. **"A bit above" turns into "rare"** (the harder mix of 2026-12-14, 65 % of a deck since 2026-12-15) → the
    writer reads "harder" as "longer, rarer, more expert" and the old traps come back ("la cesta de la compra" at A1,
    "voltage" in a theme deck). → "A bit above" has one meaning per level: the top of the level and the first step into
    the next, common, short, everyday; never rare, long, bookish or expert, never a word of a job or a field (P:
    `difficultyText`). A theme deck's rare single words are still cut (C: `tooRare`). The judge knows the mix and lists
    only what is more than a bit above, now from A1 (J). Measured by `apps/server/scripts/word-mix-eval.ts`.

## Where the rules live
- Prompts: `syllabusRule` (`src/plan/syllabus.ts`), used by the outline (`outlinePrompt`) and the tailoring
  (`tailorPrompt`) in `src/llm/tailor-plan.ts`; core decks' words see only `coreLines` (language and level).
- Code: `placeCore` (core first, theme never early, at most `themeMax`), run on the outline, in `applyTailoring` and in
  `checkSkeleton`; `tooRare` on theme decks (`src/plan/level.ts`). A plan that breaks a rule is put right, never failed.
- Judge: `judgePrompt` asks, from A0 to B1, whether a teacher would teach the deck at this level (`teacherFit`) and
  lists theme traps (`themeTrap`) with an everyday replacement. A0–A1 decks are judged too (for traps only), when they are prepared, never while the plan is made. From A0 to A2 its too-easy list is not used.
- Eval: `apps/server/scripts/plan-trap-eval.ts` runs these traps as cases with the real models and prints pass or fail.
