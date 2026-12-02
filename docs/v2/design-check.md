# V2 design check: every screen next to its approved picture

Kept by the Design check session. Last updated 2026-12-02.

**How it was checked.** The dev build on the simulator `LW Fix E` (iPhone 17), my own Metro and local server with the real AI. Two learners:
- **Maya**: speaks Spanish, level B1 from the word test, goal work, a job interview on 20 January.
- **Sara**: speaks Persian, brand new, goal travel.

Each screen was put next to its picture in `~/research/lockscreen-words/v2-design-2026-12-02/` (a newer round wins over an older picture) and next to `docs/v2/behavior.md`. The final screenshots are in `~/research/lockscreen-words/v2-videos/screens/`.

**Words used below.** *Same* = a learner sees no difference. *Fixed* = it was different and the app was changed. *Deliberate* = it is different on purpose, and the reason is written.

## Onboarding

| ID | Screen | Result | What differed | Now |
|---|---|---|---|---|
| O0a | Intro 1: Kai says welcome | Fixed | Kai was about 160 wide; the picture has about 200. | Kai is bigger. |
| O0b | Intro 2: lock screen | Same | | |
| O0c | Intro 3: decks made for you | Same (after #107) | | |
| O0d | Intro 4: review by swiping | Same (after #107) | The card swipes right and left by itself, with GOT IT and HARD. | |
| O1, O1c | Languages | Fixed | The second page also said 1/10. | It says 2/10. |
| O3 to O7 | Level, word test, estimate (V1 look) | Fixed | The counter did not count the V2 pages. | Level 3, word test 4 to 6, estimate 7. |
| O8 | Goal with "Pass an exam" | Fixed | Counter said 7/10. | 8/10. |
| O8c | Which exam? | Deliberate | The picture has a plane, a briefcase, a globe and people as icons. They say nothing about an exam. | No icons. The names are enough. |
| O9 | Words a day | Fixed | The small squares were 1, 2 and 4; the picture has none, 1 and 2. | As in the picture. Counter 9/10 (the picture's "2/10" is an old number). |
| O10 to O10d | Kai chat: name, open question, date, what first | Same | A short English line with a Persian name was drawn right to left. | Fixed: the first word decides a tie. |
| O10e | Making your plan | Deliberate | The picture's lines are personal ("for B1 and work", "for design and interviews"). | The server sends fixed steps, so the lines are general. Five steps, a bar, no typing box: as in the picture. |
| O10f | Your plan is ready (plan box) | Fixed | Numbers small and all on the left; the first deck's picture small with round corners; no picture when it came late. | Numbers large: left, middle, right. Picture flush to the left edge. The box reads the plan again until the picture is there. |
| O11 | The plan pop-up | Deliberate | The picture has arrows on the rows and no gray strip. | The rows open nothing here, so no arrows. The strip is the Decks tab's (round 2). |
| O12a to O12e | First-round tutorial | Fixed | The second line was thin. | As strong as in the picture. Panel on a third of the screen, text types in, each step waits, Undo with a green ring: same. |
| O14 | After the first round: Review home with the widget card | Same | | |

## Decks

| ID | Screen | Result | What differed | Now |
|---|---|---|---|---|
| D1 | The plan | Same | Rows go edge to edge, the square picture is flush left. | See "Deliberate, everywhere" for decks with no picture and for the tab bar. |
| D2 | Edit mode | Same | Handles on the right, a started deck has none, a row slides left to show Delete. On a fresh install one row slides left and back by itself, once. | |
| D3 | A prepared deck | Fixed | With 27 words one square fell onto a second line. | The squares stay on one line and get narrower. |
| D3b | A tapped word: one card, back side only | Same | | |
| D4 | A deck that is not prepared | Fixed | A deck that is being prepared right now said the same line as a far deck. | It says "Kai is making the cards of this deck now. Come back in a minute." |
| K1 | Kai chat from the Kai button | Fixed | Big Kai and a tall header; the X had no circle. | Small Kai, short header, X in a gray circle (round 4). |
| K5 | Change my plan | Same | Kai's short lines, the "What changed" card, "Change something else" and "Show my plan". | |
| K2 to K4 | Own deck, single word, a normal day | Same (V1 look, unchanged) | | |

## Review

| ID | Screen | Result | What differed | Now |
|---|---|---|---|---|
| R1, R1b | Review home, with the widget card | Fixed | Headline one size too big, the deck line too big, Kai too small. | As in the picture. No plan band here. |
| A3, A4 | Card front and back | Same | | |
| A5 to A5c | Swipes: Hard, Got it, Too easy | Same | Checked by the tests; a held swipe could not be photographed. | |
| PR1 to PR1c | Fill the gap, right, wrong | Same | The round said "12 words left" for 10 words and 2 checks. | A check is not a word: "10 words left". |
| PR2 | Pick the meaning | Fixed | "What does it mean?" was missing under the word. | It is there. |
| PR2b | Pick the meaning in the learned language (B2 and up) | Same as PR2 (not walked) | Neither learner is B2. It is the same card as PR2; only the options' language differs, and the server picks it. Checked by the tests. | |
| PR3 | A swipe skips a check (SKIP) | Same | Checked by the tests. | |
| A9 | All cards done, "Learn 5 more words" | Fixed / Deliberate | With the widget card on top, Kai touched the card. The picture's line says "and learned 10 new words". | Kai is smaller with the card. The line stays general: the app is not told how many of today's words were new. |

## Profile

| ID | Screen | Result | What differed | Now |
|---|---|---|---|---|
| P1 | Profile | Fixed | No "Change" on the goal box. The goal could start with a small letter. | "Change" opens the Kai chat. The goal starts with a capital letter. |
| P3 | Log in | Fixed / Deliberate | No marks on the three buttons. | Apple, Google and mail marks. The last line says "Logging in is not ready yet": the three ways are not wired (they need the accounts). |
| | Lock screen widget: how to set it up | Fixed | The V1 page and V1 words. | The card's words ("Put your hard words on your lock screen", "It takes 1 minute."), the phone, three steps, and "I set it up". It opens from Review home's card and from Profile. |

## Empty and waiting states

| State | Now |
|---|---|
| A tab or a deck did not load (no internet) | Kai (offline), what did not load, "Check your internet, then try again.", Try again. |
| No plan yet (Decks) | Kai, "Your next 1,000 words", one line, "Make my plan". While it is made: Kai works. If it fails: Kai says oops, "Could not make your plan. Try again." |
| The plan failed in onboarding | Kai's kind line and "Try again". |
| Nothing to review | Kai, "Nothing to review today", "Your new words come from your plan, on the Decks tab." (it named the V1 chat before). |
| A deck or a word with no picture | A quiet gray square with a small icon. |

## The app in Persian (Sara)
The whole fresh walk was done in Persian: intro cards, questions, Kai's lines with Persian under them, tap options in Persian, the plan box, the tutorial, quick checks, the tabs.

| Where | What differed | Now |
|---|---|---|
| Goal, words a day, level | The label sat on the right, far from its icon. | The label stays next to its icon. |
| Intro card 3 | The English deck names moved to the right and ran under Kai. | They stay next to their pictures. |
| "Making your plan" | Each step's text was far from its dot. | Next to its dot. |
| Profile settings, deck rows, deck page | The name sat against its value; the small lines were on the other edge than the title. | On the left edge, like the title and the squares. |
| Quick check | "What does it mean?" was on the other side than the word. | Under the word. |

## Deliberate, everywhere
- **Tab bar.** The app uses the iPhone's own tab bar (iOS 26: a floating glass bar). The pictures show a flat bar.
- **A new word's square is the lightest green**, not gray as in the pictures. This is Hamid's rule of 2026-11-25 (one color per word, everywhere).
- **Decks with no picture.** The server draws pictures for the prepared decks only (the next two or three). The other rows show the quiet gray square. The pictures show a drawing on every row.
- **Persian and Arabic.** Text is right-aligned; the layout is not mirrored (tech debt, `behavior.md`). In rows with a name and a value (Profile settings, the line under a deck's name) the name stays on the left edge, so it does not sit against the value.
- **Dev builds only:** two small gray lines under Review home (the widget's address and the user's id) are for the test flows. A Release build does not have them.

## Decided
- The step counter: one number per page, "Which exam?" keeps the goal's number, the Kai chat is the tenth.
- "Change" on the goal box opens the Kai chat: the goal is changed by telling Kai.
- "I set it up" on the widget page closes the card on Review home (the server keeps it closed).
- Whole pages that fail show Kai; a chat that already has Kai in its header keeps the short error.

## Tests replaced
- `onboarding-flow`, `onboarding-screens`, `word-test-screens`, `onboarding-intro`: the step numbers (rule changed: the counter counts the V2 pages).
- `review-v2-round`: four checks of "2 words left" with a quick check on screen (rule changed: a check is not a word; they now check the item's place or its label).
- `profile-tab`: the widget page's title (rule changed: V2 words).
- `review-screens`: the "nothing to review" line (rule changed: words come from the plan).

## For the lead (server, not changed here)
- After **"Change my plan"** the decks that were made again lose their pictures until the server has prepared them again (Maya's decks 2 and 3 showed the gray square right after the change).
- A fresh plan's **first deck got no pictures** (`pictures_status = failed`, 0 of 27), while decks 2 and 3 were fine. Nothing draws a failed deck again, so the plan box and the whole first round had no pictures. Drawing it again by hand worked on the second try.
