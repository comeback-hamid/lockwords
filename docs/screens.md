# Screens

Every screen in the approved Figma file, with a direct link. **Figma wins** when this list and Figma disagree. **Newest look: Figma V3** (next section); flow and copy: V2.
Figma file (V1, no Speak): https://www.figma.com/design/HSABWihDUDlsVz85aixHiT · frame size 393×852. The old file (cRusagDF0itPxGEvDtr44K) is kept only for the Speak screens.

Rules for every screen and for every Kai chat are in `docs/product.md` (sections 4, 7 and 11). Read them before building a screen.

## V3 look (2026-12-08): the newest pictures

Figma file (V3): https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl · same frames, order and sizes as V2, in the new "Paper notebook" look, plus Hamid's changes of 2026-12-08. **V3 changes only the look.** Text and behavior come from `docs/product.md` 7.0 and the V2 rows below; where a V3 picture disagrees with product.md, product.md wins. Motion and timing: `docs/v2/behavior.md`, "V3".

Hamid's walkthrough of 2026-12-08 changes these frames (redrawn in the same round; some node ids may change, so start from the page link):
- **Review and every practice page:** the new top bar and row (Undo · deck name link · speaker), the card lower, swipe help with room under the card, swipe labels near the center in reversed colors, the round Kai button in place of "Make a sentence with Kai".
- **Practice:** pick the meaning with no speaker in the options; **Spell it** with letter slots and spare letters; **Make a sentence** with a big title, no picture, no chat, a small result box; hints as gray text ("Swipe to skip").
- **Round end:** RC1, RC2 and RC3 are **one** round page ("Great job, Maya!", planted and watered big, each number under its icon (item 127, 2026-12-09), "Swipe to continue" under the card). **C1 is removed** (commitment only in onboarding). KE1 and KH1 are removed (Kai's messages are chat pages KM2 to KM4).
- **Widgets:** W1 lock screen with the plant icon and no Kai next to the word; W2a with two landscape video slots; W3 with the word's picture; the widget story frames (one word in five looks).

| ID | Screen | Figma |
|---|---|---|
| Pages | Onboarding · Review · Kai tab · Decks · Profile and widgets · Dark mode · Components · Icons · Foundations | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6004-1690) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6004-1691) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6004-1692) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6004-1693) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6004-1694) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6059-6603) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6004-1689) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6004-1688) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6004-1687) |
| O0a / Login | Welcome: Kai, "Hello, I'm Kai", Let's start, "I already have an account" · the log in page it opens | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-5589) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-5666) |
| Intro 1–4 | The 4 V2 intro cards with dots; card 4 "Words grow like plants" (spaced repetition) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-5749) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-7305) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-7394) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-7476) |
| O8b / O8c | **Two questions after the goal** (2026-12-14): how many language apps are on your phone · would you pay for an app that does only one thing: grow your vocabulary (2026-12-23). The pictures count 8/12 and 9/12; the app says 9/12 and 10/12, because the goal is page 8 | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6160-9816) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6160-9898) |
| O8d | **Kai uses AI** (2026-12-15): who gets what the learner writes and says, links, "Agree and continue". Built in code first (`src/app/ai-permission.tsx`); not drawn in Figma yet | – |
| O9 | Words a day (5 · 10 · 15 · 20), before the chat | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-16574) |
| O9c / O9d | **The 2-minute promise** (2026-12-14; this is the page in the app, O9 above is not): empty (the button is off) · signed (the name in green, "Signed today") | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6148-3644) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6148-3749) |
| O10–O11 | Kai chat in the V2 chat look (Kai header, no avatar next to messages, max 3 tap answers above the text box), Making your plan with the moving light, plan box, plan pop-up | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-5997) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-10705) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-10935) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-11998) |
| O12a–e | Swipe lesson, the coach in the bottom third | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-12892) |
| O14 / O14b | Streak card ("Day 1 done!") · commitment 5 / 10 / 15 days on the plain screen (**O14b is not in the app** since build 18, item 118) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-15633) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-15795) |
| R1, S1 | Review: top bar with progress bar and streak flame; row with Undo, deck name link, speaker; card; swipe help under it · S1 the streak card in a round | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6008-5) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6059-2046) |
| D1–D4 | Decks: "Your plan" band with plants and legend · edit · deck page · deck not ready · shrunk band | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6014-4) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-7646) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6014-354) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-8444) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6014-545) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-8586) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6059-4490) |
| D1d | My plan, top band with no personal goal line (2026-12-14): "YOUR PLAN", "Your next 1,000 words", the bar, "360 planted · 640 to go", the garden, a small Kai | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6151-2947) |
| K1–K4, K11 | Kai tab (build 12, 2026-12-09): no buttons above the text box · K2 the add-word card (word, meaning, big "Add to my words") · K3 Kai teaches "add your own words", the added card · K4 Kai teaches "a deck on any topic" · K11 several words in one table with "Add all" | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6012-4) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6012-226) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6012-379) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6012-547) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6104-1269) |
| P1, P3, N1 | Profile with the 6 plants and the legend · log in · notification idea | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6017-4) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-15934) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6059-5546) |
| W3b | Home screen widget, dark | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-16009) |
| Dark | Dark copies of R1, D1, K1 and intro 4 | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-17750) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-17837) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-18120) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6062-18258) |

## V2 screens (2026-12-02): these win over the V1 list below

Figma file (V2): https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW · Hamid approved these screens on 2026-12-02. Rows marked **round 2** show his changes of 2026-12-03 (`docs/v2/round-2.md`), drawn from the built app. What a picture cannot show (animation, typing text, what waits for what) is in `docs/v2/behavior.md`. The V1 file and the list below describe the live app on `main`.

### Onboarding

| ID | Screen | Figma |
|---|---|---|
| O0a–O0d | Intro cards: Kai says welcome, lock screen, decks made for you, review by swiping (second state of card 4: 4018:2608) | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=2068-2490) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=9-611) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4006-1583) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4006-1705) |
| O8 / O8c | Goal with "Pass an exam" · Which exam? | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=9-263) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4006-1793) |
| O9 | Words a day (and the same page in the learner's language: 4014:3688) | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4006-1884) |
| O10g | **Round 2:** Kai's goal question (always asked: what the learner wants to reach in 3 to 6 months). With the switch on, options are one line in the learner's language | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4030-3495) |
| O10–O10d | Kai chat: name, an open question (no options), a date, what first | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=239-1926) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4008-1805) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4008-1914) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4008-2020) |
| O10e / O10f | Making your plan · Your plan is ready (plan box). **Round 2:** the band's sentence comes from the goal answer, never from "what first" | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4008-2129) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4008-2241) |
| O10e (fa) | **Round 2:** Making your plan for a Persian learner with the switch on: title and steps one line, in Persian only | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4030-3573) |
| O11 | The plan pop-up (round 2: the goal sentence; 2026-12-14: no goal sentence, the band of D1d) | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4009-2063) |
| O12a–O12e | First-round tutorial, 5 steps (in the learner's language: 4018:2843). Round 3 (2026-12-05): "N words left" counts every item, quick checks included; O12a's "10 words left" in a round of 10 words and 2 checks reads "12 words left" in the app | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4011-2114) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4011-2195) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4011-2287) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4011-2379) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4011-2471) |
| O14 | After the first round: Review home with the widget card | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4014-3864) |

### Decks

| ID | Screen | Figma |
|---|---|---|
| D1 / D1b | The plan: green band, gray strip with Edit, deck rows, Kai button. **Round 2:** a picture on every row; a word never reviewed has a gray square · a red dot on the Kai button when Kai has something to say | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=2225-157) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4028-1067) |
| D2 | Edit mode: drag handles, one row slid left to show Delete | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4012-627) |
| D3 / D3b | A prepared deck · a tapped word. **Round 2:** the review card's back side, same size and ratio, no "Make a sentence" | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=132-1077) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4020-633) |
| D4 | A deck that is not prepared yet | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4012-944) |
| KT1–KT4 / D1 / D3 / TB | **Round 5:** the Kai tab (Profile button, add row, word and deck cards) · Decks with framed pictures and "+ New deck", no Kai button · deck page picture · tab bar Decks · Review · Kai with the dot | page "Kai tab · round 5 (2026-12-05)": [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4057-2217) |
| K1 / K5 | Kai chat from the Kai button · Change my plan | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=2190-1765) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4012-1062) |
| K6a / K6b / K7 | **Round 2:** Kai's notice. Step 1: "easy for you?" with two options · answered (Kai watches 20 more words) · step 2: the plan changed, "What changed" and "Show my plan" | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4028-1422) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4028-1499) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4028-1576) |
| K2–K4 | Own deck, single word, a normal day (V1 look, unchanged) | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=247-1433) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=247-1558) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=2053-868) |

### Review

| ID | Screen | Figma |
|---|---|---|
| R1 / R1b / R1c | Review home · with the widget setup card · **round 2:** after the first round of the day, "Continue" in place of "Start" | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=2225-275) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4014-1391) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4027-1110) |
| W2a–W2d | Widget how-to page, iOS (2026-12-05): two step videos with Set up buttons · the "watch first" line · lock screen set up · both set up | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4053-1468) |
| A3–A5c | Card front, back, swipes: Hard, Got it, Too easy | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=62-952) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=62-1193) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=62-1384) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=132-1460) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=132-1533) |
| PR1–PR1c | Quick check: fill the gap · right · wrong | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4010-962) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4010-1037) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4010-1141) |
| PR2 / PR2b | Quick check: pick the meaning, in the learner's language · in the learned language | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4010-1244) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4010-1322) |
| PR3 | Quick check: any swipe skips it | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4010-1400) |
| PR4 | **Round 2:** practice in a next round: a quick check for a word of the round before (same look; right changes nothing, wrong counts as Hard) | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4027-1162) |
| A9 | **Round 2:** All cards done: "Continue" (it replaces "Learn 5 more words"), "You finished this round. Continue to practice these words and learn 5 new ones.", and Kai's row "Kai has something to say" when Kai has a notice | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=62-1506) |
| RC1 | **Round 4:** the round card at the end of every round: counts, streak line, "SWIPE TO CONTINUE", confetti | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4052-1890) |
| RC2 | **Round 4:** big celebration: first round card of the day with a streak milestone (the number big) | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4052-2021) |
| RC3 | **Round 4:** "That's all the new words for today. Now we practice." | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4052-2198) |
| RC4a / RC4b | **Round 4:** nothing more today: "Come back soon" · "All done for today" (no swipe) | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4052-2330) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4052-2456) |
| KM1 | **Round 4:** Kai's message on the empty stack between rounds: "Kai has a message for you", "Show message" (**not in the app** since build 18, item 114: the app opens the Kai tab) | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4052-2582) |
| KM2 / KM3 | **Round 4:** Kai's message chat with the text box and the mic: step 1 tells (OK 👍) · step 2 asks (Yes / No) (**not in the app** since build 18: the same talk is in the Kai tab's chat) | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4052-2734) · [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4052-2794) |
| R1b | **Build 18:** a card with no picture shows the word's plant; a two-line word begins both lines beside the plant (item 124) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6132-2809) |
| R2b | **Build 18:** the Kai button's coach on the card back, "Tap Kai to ask about this word" (item 117) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6132-2916) |
| R2c / R2d | **Build 26:** the word info line at the bottom of the card back, left of the Kai button: "noun · everyday · B1" · the same in the learner's own language (plain gray text, at most 3 parts; `src/review/word-info.tsx`) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6154-3822) · [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6154-3949) |
| PR1d / PR1e | **Build 18:** an answered practice leaves as a swipe: right with GOT IT · left with HARD (item 113) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6132-3016) |
| KN1 / KN2 / KN3 | **Build 18:** Kai's message as a talk in the Kai tab: typing dots · the message with its answers · "Back to Review" (item 114; KM1 to KM4 and K6 to K8 are marked "REMOVED b18" in the file) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6134-1364) |
| RA | **Build 18:** Kai asks for the daily word reminder, a sheet over the round card (item 121); the notification is N1, the Profile row is in P1 | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6132-3224) |
| Garden clips (2.2) | The 17 garden clips and their lengths (plant, water, grow, step back) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6145-167) |
| Garden stage / Unseen | **Build 20 (2.2):** a word not planted yet is the empty pot (build 18 had a mound of ground) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6118-233) |
| — | **b20 practice minutes (2B, 2026-12-12): no Figma frame yet** (tasks.md 3.2). The app follows `openspec/changes/b20-practice-minutes` and the V3 round card look: the clock row (circle and `m:ss`) in place of R1's progress bar; the end cards (celebration, Day 1 with the promise line, "You planted N words", "You watered N words") in place of RC1 to RC3 and S1; the practice more page; the "See you tomorrow" page. RC4a / RC4b stay as the empty stack's lines. **The end of a practice has frames since 2026-12-14** (file `r8NCAP58oDg6gIE0vaaFjl`): E1 `6150:3550` the planted card (big planting picture, word chips), E1b `6212:4211` the planted card with 20 words (8 chips, then "+12 more"; Hamid 2026-12-14: at most 8, fewer when they do not fit; the watered card does the same), E2 `6150:3759` the watered card (the watering animation, word chips), E3 `6150:4026` the practice more page ("How much time do you have?" 2 · 3 · 4 min; the frame is drawn with 3 · 4 · 5, the decided choices are 2 · 3 · 4 starting on 3), E4 `6150:4142` "See you tomorrow!" (Kai awake, two small numbers). RA now shows over the practice more page | — |
| — | **Round 4 note:** the Review tab is always the stack; R1, R1c and A9 are for the builds that are out | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=4052-2864) |

### Free version (approved 2026-12-14; `openspec/changes/free-limits`; F4 to F7 parked: the widget is free for now)
V3 file, page "7 · Free version (2026-12-14)". Every "Try Pro" button opens the paywall.

| ID | Screen (`src/app/paywall.tsx`, route `/paywall`) | Figma |
|---|---|---|
| PW1 | Step 1, what you get (small iPhone: `6166:4417`) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6165-4405) |
| PW2 | Step 2, the free week (small iPhone: `6188:4429`) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6163-4438) |
| — | **No Figma frame:** the free week was used before (step 1 shows "$49.99 a year" and "Get Lockwords Pro", no step 2), and the pop-ups (offline, failed, waiting for a parent, nothing to restore) | — |

| ID | Screen | Figma |
|---|---|---|
| F1 | Practice more, free, 2 minutes left: one button, no chips, quiet Pro link | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16214) |
| F2 | The 4 free minutes are used: "Try Pro free for 7 days", "See you tomorrow" | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16229) |
| F3 | See you tomorrow, free, no minutes left | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16244) |
| F4 | Widget card, locked (PARKED) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16297) |
| F5 | Widget guide, locked (PARKED) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16713) |
| F6 | Lock screen widget, locked (PARKED) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16757) |
| F7 | Home screen widgets, locked (PARKED) | [open](https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl/?node-id=6172-16769) |

### Profile

| ID | Screen | Figma |
|---|---|---|
| P1 | Profile: you, goal, settings, account, your memory | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=2226-331) |
| P3 | Log in | [open](https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW/?node-id=28-1017) |

# V1 screens (the live app)

## Onboarding

| ID | Screen | Figma |
|---|---|---|
| O0 | Hello: a very big Kai waves, “I’m Kai, welcome to Lockwords”, Start (first screen after the splash) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2068-2490) |
| O1 | I’m learning | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=9-475) |
| O1b | I’m learning · Other | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=37-756) |
| O1b · Did you mean | Typed language looks misspelled | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2043-2226) |
| O1b · Not recognised | Typed text is not a language (iOS alert) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2043-2306) |
| O1c | I speak | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=134-1542) |
| O2 | Welcome (lock screen page; Kai is 168 wide; the sample word is in the learned language) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=9-611) |
| O3 | Level | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=9-115) |
| O4 | Word test · Basic | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=9-395) |
| O5 | Word test · Intermediate | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=37-1440) |
| O6 | Word test · Advanced | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=37-1615) |
| O6b | Word test · Expert (only after 15+ advanced words) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2028-2193) |
| O7 | Your estimate | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=37-1870) |
| O7b | Your estimate · Starting fresh | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2028-2277) |
| O7c | Were you guessing? (Try again) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2028-2308) |
| O8 | Goal | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=9-263) |
| O8b | Goal · Other (Your reason) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2020-2129) |
| O9 | Interests (20, pick 1–5) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=28-618) |
| O9b | Interests · 5 of 5 picked | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2020-1974) |
| O10 | Kai · Hello, your name | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=239-1926) |
| O10 · typing | Kai is typing: dots before every Kai bubble (every chat) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2059-2393) |
| O10 · talk back | A question off the script, Kai's answer, the question again | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2059-2420) |
| O10b | Kai · Chat language | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=239-2010) |
| O10c | Kai · What I do, pick your words | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=239-2123) |
| O10d | Kai · Your deck, generate | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=239-2255) |
| O10e | Kai · Making your deck | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=239-2369) |
| O10f | Kai · Deck ready, practice | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=239-2483) |
| O12 | Practice · front | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=280-1900) |
| O12b | Practice · back · picture | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=280-1974) |
| O12c | Practice · back · high level | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=280-2092) |
| O13 | Use it | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=280-2179) |
| O13b | Use it · Checked (thumbs up) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=280-2253) |
| O13c | Use it · Feedback | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=280-2335) |
| O14 | Hard words widget | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=28-757) |
| O15 | Trial reminder (V1, removed from the app with paywall-v3) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=135-1666) |
| O16 | Paywall (V1, removed from the app with paywall-v3) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=135-1703) |
| Later | · Save progress | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=28-1017) |

## New words

| ID | Screen | Figma |
|---|---|---|
| N1 | First visit | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=247-871) |
| N1b | Kai is typing | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2053-640) |
| N2 | Deck ideas | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=247-1018) |
| N3 | Making a deck | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=247-1164) |
| N4 | Deck ready | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=247-1279) |
| N4b | Going to Review | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2053-745) |
| N5 | My own deck | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=247-1433) |
| N6 | A single word (Random Words) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=247-1558) |
| N7 | Deck (words) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=132-1077) |
| N8 | A normal day · translation off | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2053-868) |

## Review

| ID | Screen | Figma |
|---|---|---|
| A2 | Start (Kai) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=261-845) |
| A3 | Front | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=62-952) |
| A4 | Back | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=62-1193) |
| A5 | Swipe left · Hard | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=62-1384) |
| A5b | Swipe right · Easy | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=132-1460) |
| A5c | Swipe up · Know it | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=132-1533) |
| A6 | Use it (Kai chat) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=261-1191) |
| A6b | Use it · Checked (thumbs up) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=261-1296) |
| A6c | Use it · Feedback | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=261-1402) |
| A7 | Streak card | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=62-859) |
| A9 | All done today | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=62-1506) |

## Speak (after v1, links go to the old file: the Speak page is deleted in V1)

| ID | Screen | Figma |
|---|---|---|
| SP1 | Intro (first visit only) | [open](https://www.figma.com/design/cRusagDF0itPxGEvDtr44K/?node-id=252-628) |
| SP2 | Topics (swipe cards) | [open](https://www.figma.com/design/cRusagDF0itPxGEvDtr44K/?node-id=252-730) |
| SP3 | Talk · Kai speaking | [open](https://www.figma.com/design/cRusagDF0itPxGEvDtr44K/?node-id=257-1145) |
| SP4 | Talk · You talking | [open](https://www.figma.com/design/cRusagDF0itPxGEvDtr44K/?node-id=257-1236) |
| SP5 | Talk · Typing (keyboard) | [open](https://www.figma.com/design/cRusagDF0itPxGEvDtr44K/?node-id=257-1328) |
| SP6 | Talk · Summary | [open](https://www.figma.com/design/cRusagDF0itPxGEvDtr44K/?node-id=211-564) |

## Progress (tab)

| ID | Screen | Figma |
|---|---|---|
| P1 | Progress (tab) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=183-1185) |
| P3 | Deck words | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=275-443) |

## Widgets

| ID | Screen | Figma |
|---|---|---|
| v1 (2026-11-25) | Lock Screen: inline, rectangular 160×72; one tint; hard words only | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2122-262) |
| v1 | Home Screen · light: medium 338×158, small 158×158 | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2122-484) |
| v1 | Home Screen · dark | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2122-686) |
| v1 | Home Screen · tinted (iOS removes color) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2122-895) |
| v1 | Story · one word, five looks | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2122-1102) |
| v1 | Story · lock screen states | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2122-1481) |
| v1 | Story · medium widget states | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2122-1800) |
| v1 | Components · 08b Widgets v1 (and "Kai mono") | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2121-1007) |
| OLD | The two rows below are the design before 2026-11-25 (answer buttons, "words due"). Not v1. | |
|  | iPhone · Lock Screen (inline, rectangular 160×72, circular 72×72; one tint) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=284-184) |
|  | iPhone · Home Screen (medium 338×158, small 158×158; full color, buttons work) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=284-244) |

## Design system

| ID | Screen | Figma |
|---|---|---|
|  | Foundations (colors, word levels, type, spacing, radius, elevation) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=8-2) |
|  | Components · 01 Core | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=7-352) |
|  | Components · 02 Icons | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=69-981) |
|  | Components · 03 Onboarding | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=69-995) |
|  | Components · 04 Cards & practice | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=69-1000) |
|  | Components · Flashcard · rules (picture, word size for long phrases, speaker place, swipe label, flip) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2070-4259) |
|  | Components · 05 App · tabs & review | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=69-1008) |
|  | Components · 06 Assistant (chat bubble, composer, Kai poses) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=206-822) |
|  | Components · 07 Progress & paywall | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=287-183) |
|  | Components · 08 Widgets | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=287-185) |
|  | Components · 09 Image assets | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=128-859) |

## Added 2026-11-25 (phone test 4)
| What | Figma node |
|---|---|
| Kai pose `reviewing` (holds flashcards; the Review start screen A2) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2100-984) |
| Composer states: typing 3 lines, typing 6 lines, recording, writing, error note | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=207-838) |
| Stamp (swipe label with the note inside) and the "SWIPE LABELS" examples | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=59-813) |
| Flashcard · rules (picture shares, word lines, Use it on every card) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2070-4259) |
| Review page note "Round rules" | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2105-827) |
| Tab bar with the small red dot on Review | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2104-1180) |

## Web (the web app only; Figma page "Web", approved 2026-11-25)
The web app shows the phone screens above. These frames say how they sit in a browser window.

| # | Screen | Figma |
|---|---|---|
| W1 | Desktop (1024 px and wider) · New words: side bar on the left, the chat as a 600 px column | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2128-156) |
| W2 | Desktop · Review: the card in a 480 px column, the keys named under it | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2139-2) |
| W3 | Desktop · Progress | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2130-2) |
| W4 | Desktop · Onboarding: one centered 480 px column, no side bar | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2132-2) |
| W5 | Desktop · Use it (480 px column, no side bar) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2140-2) |
| W6 | Desktop · Deck page (480 px column, no side bar) | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2141-2) |
| W7 | Tablet (600 to 1023 px) · New words: one centered column, the tab bar under it | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2142-2) |
| W8 | Phone browser (under 600 px) · Review: as the phone | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2143-2) |

## App icon
Page "App icon" (added 2026-11-25). Made in code by `npm run icon:app`.

| | Frame | Figma |
|---|---|---|
|  | App icon: light, dark, tinted | [open](https://www.figma.com/design/HSABWihDUDlsVz85aixHiT/?node-id=2169-157) |
