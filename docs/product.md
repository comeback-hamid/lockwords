# Lockwords — Product

Owner: Hamid. Builder: Fatima. Last big update: 2026-11-16.

This file is the big picture: **why** Lockwords exists, **who** it is for, **what is in v1**, and the rules that never change. It changes rarely.
- Detailed behavior of each feature (requirements + WHEN/THEN scenarios) lives in `openspec/`. Detail is decided when we build that feature.
- **"(open)"** means not decided yet. Do not invent it in code or specs: ask Hamid.
- **What wins:** Figma → this file → every other doc. Background history (not in this repo): `~/research/lockscreen-words/LOCKWORDS-V1.md`. The Netlify web funnel is **not** a source of truth. Ignore it.

| File | What it is |
|---|---|
| `docs/product.md` | This file. What is decided. Read it first. |
| `docs/screens.md` | Every Figma screen with a direct link. **Figma V3 (the look, 2026-12-08): https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl**. Figma V2 (flow, sizes, copy): https://www.figma.com/design/iuEbG8tNDzl5Hkc6eoWxFW (V1, the live app: HSABWihDUDlsVz85aixHiT) |
| `docs/dev-guide.html` | How we build: stack, repo, agent rules, tests, daily loop, ship. |
| `docs/design/CHARACTER-KAI-V2.html` | **Kai v2** (the sprout in the pot, Figma V3): the animation guide. The app plays it (2026-12-09), and a tap on Kai makes him squash and spring back. Parts and pins, every state with its timing, the garden growth, motion rules, a live playground and the JSON spec (`#kai-spec`). Use it to build Kai's moves. |
| `docs/design/CHARACTER.html` | The old pixel Kai (before V3): spec + reference renderer. No longer in the app; kept for history. |
| `docs/design/speak-prototype.html` | Motion prototype of the Speak talk. |
| `docs/design/pixel-meadow.html` | Pixel meadow for My words. |
| `docs/design/ILLUSTRATION-STYLE.md` | The one picture style for card and deck pictures. |
| `docs/product-review.md` | The Review page in detail (card round, swipes, Use it). The onboarding practice reuses it. |

---

> **V3 (Hamid, 2026-12-08):** a new look (Figma V3) and a list of changes, all in **7.0**. 7.0 wins over every older line in sections 7 and 11.
>
> **This is the V2 product doc** (branch `v2`, Hamid, 2026-12-02): a plan for the next 1,000 words, tabs My plan · Practice · Kai (build 20, 2026-12-12: Decks became **My plan**, Review became **Practice**; round 5; Profile is a round button on the Kai tab). Lines marked "V2" win over older lines in the same section. How V2 is built: `docs/v2/README.md`. The live V1 app is described by this file on `main`.

## 1. Problem
People learn new words, then **forget** them. They don't open study apps every day. And the words they do remember, they **can't use** when they speak or write.

Lockwords fixes both, in this order:
1. **Remember** the words, with almost no effort: words on the lock screen + fast swipe review (spaced repetition).
2. **Use** the words: write a sentence with a word (Use it). Voice talks with Kai (Speak) come in a later version.

**Promise:** learn the words you need, keep them, and use them.

## 2. Who it's for
**Anyone learning any language, from any mother tongue.** No single first group.
- Every language works from day one. Decks, meanings and examples are **made on demand** for the user's target language and mother tongue.
- Every deck fits the user's **level, goal and interests**.
- Beginners get simple, concrete words with translations. Higher levels get phrases and collocations, and meanings in the target language.

## 3. Core idea
A **minimal flashcard app that gives you a plan for your next 1,000 words**. (V2, decided by Hamid 2026-12-02. V1 was: the learner makes decks with Kai.)
- **A plan made for you.** About 40 decks, written for you from your level, goal, job and first wish after a short chat with **Kai** (our pixel character).
- You review with **fast swipes**: → Got it · ← Hard · ↑ Too easy.
- Your **hard words live on your lock screen**.
- **Quick checks** inside the round test the words you called easy.
- **Make a sentence** turns known words into words you can use. (**Speak**, voice talks with Kai, comes later.)
- You can still make your own deck, add single words and change the plan: open the Kai tab.

**The key lesson from ~214,000 competitor reviews:** we win or lose on **trust**. Wrong AI words, lost cards and paywall tricks kill these apps. The widget brings people in. The plan, review and practice make them stay and pay.

## 4. Rules that never change
1. **Minimal.** Few buttons. One green primary button per screen.
2. **Swipes always mean the same thing:** → Got it (you see it less) · ← Hard (you see it more, and it goes to the lock screen) · ↑ Too easy (it leaves the deck and a harder word takes its place). Tap flips the card.
3. **Personal and practical.** The plan fits level and goal. We teach language people use: phrases, phrasal verbs, collocations and useful expressions, not rare words. Every word has a sound button.
4. **SRS under everything.** The server owns the SRS rules. The app never decides them.
5. **Quality first.** Every plan is written by the strongest writer model with the content rules (7.8) and its words are checked against the learner's level before they see them. Every AI card is checked before it is saved. Say "made for you", not "AI".
6. **Honest pricing.** The price is shown up front. Free limits never get tighter after launch. Cancel takes 2 taps.
7. **No lost cards.** Sync never deletes cards.
8. **Kai is our own character.** Never use another company's mascot.
9. **The level is always respected.** A0 gets no idioms. A learner's own language is used where they cannot read the learned one yet (see 7.6).

## 5. Goals
- **Launch:** v1 in about **one week** (target: 2026-11-23). App Store submission + web app.
- **Success metrics** (targets are (open)):
  - Day-7 retention
  - Install → trial
  - Trial → paid
  - Widget added (% of users who add the lock-screen widget)

---

## 6. v1 scope
**V2 note:** the table below is the V1 scope. V2 changes are in sections 3, 4 and 7. Still not in V2: Speak, photo or link → deck, offline review, answering on the widget. (Dark mode came with V3, see below.)

| In v1 | Not in v1 (later) |
|---|---|
| iOS app + Android app + web app (Android added 2026-11-25, Hamid: the same app with every function of the iOS app) | |
| Onboarding with level + word test + first deck with Kai | Web-to-app funnel (buy on web, then app) |
| New words tab: chat with Kai, daily deck ideas, own deck by talking | Sharing decks (link / QR) + web deck maker for teachers |
| Kai free questions ("How do I say…?", "I have a question") | Add my own single word |
| Review tab: swipe cards, SRS, Use it | **Speak tab** (3-minute voice talks with Kai): next version |
| Progress tab: My words, progress, decks, deck words | Answering on the widget (Easy / Hard buttons) |
| | Offline review |
| | Photo, link or YouTube → deck |
| Lock-screen + home-screen widgets (iOS) | Easy-mode / other practice types |
| Paywall (soft) + free weekly limits | Dark mode |
| Sign in: Apple, Google, email code | Public deck library, teacher dashboard |

**(open): in v1 or later?** Daily reminder push · Export to CSV · Recently deleted (30 days) · Report this card.

---

## 7. How it works (big picture)
Screen details are in Figma. Behavior details go in `openspec/` when we build each feature.

### 7.0 V3: the new look and Hamid's changes of 2026-12-08 (they win over every older line in sections 7 and 11)
Source: Hamid's spoken list and his Figma walkthrough of 2026-12-08 (`~/research/lockscreen-words/feedback-2026-12-08.md`). Figma V3: https://www.figma.com/design/r8NCAP58oDg6gIE0vaaFjl. More detail on motion and timing: `docs/v2/behavior.md`, "V3".
- **What V3 changes:** the **look** (half garden, half paper notebook; no notebook lines) and the changes in this section. **Flow, order, sizes, copy and behavior come from this file and V2**, not from the V3 pictures. Where a V3 picture shows other text or behavior than this file, this file wins.

**Garden words and plant stages** (they replace the level squares everywhere)
- **Planting** = learning a new word. **Watering** = practicing a word. The app uses these words.
- A word's stage is shown as a **plant**, never as a green square: stage 0 = **seed**, stage 1 = **sprout**, 2 = **young plant**, 3 = **bud**, 4 = **flower**, 5 = **full bloom**. **Since 2026-12-09 (item 107, 7.5) a seed is a word the learner planted** (first Got it or Hard); a word not met yet has no plant (the app part of item 107 draws it; until then it shows as a seed). The plant sits **next to the word, icon only, no text** (on the card, in deck word lists, in the deck word card, on the widgets). **Each plant stands on a soft round cream circle** (Hamid, 2026-12-09, build 12: alone, the icon sat low and looked loose). The circle is as tall as the word and centered with it; the flower may stick out a little. This holds wherever a plant shows in the app: the card, deck word lists, the deck word card, the level page, the garden, Kai's word chip. Not in a row of many tiny plants (a deck card's row), not on the drawn phone, and not on the widgets.
- **Legend** wherever all stages show together (Decks top band, Profile "Your memory"): seed = **"New"**; full bloom = **"Mastered"**, with the number of words under each plant. **Nothing under the 4 middle stages** (Hamid, 2026-12-09, build 12: the line that joined them and its "Learning" label are gone).
- No green squares anywhere: not on deck rows, not in word lists, not on the lock screen or home screen widget.

**Tab bar:** new icons. Practice (was Review) = two cards at an angle. My plan (was Decks) = a list. Kai = a very simple Kai.

**Onboarding**
- **Welcome:** Kai, "Hello, I'm Kai", **Let's start**, and **"I already have an account"**, which opens the log in page.
- **Intro cards:** the 4 V2 cards with dots and V2's copy. **Card 4 is "Words grow like plants"**: it explains spaced repetition with the plants (a seed at the start, a flower at the end). **Build 12 (Hamid, 2026-12-09):** under each stage the card writes its time, so time passing is clear: **New words · 1 day · 3 days · 1 week · 1 month · Mastered**. (The real waits are in 7.5. Hamid, 2026-12-09: the card keeps these labels.) Its one line names spaced repetition: "Spaced repetition: you review each word on a schedule, so it sticks." **Card 1 shows the whole phone** (small, all four corners round), not a phone cut off at the bottom. **Card 3's line** is "Swipe right: **less review**" and "Swipe left: **more review**": what the swipe does is bold.
- **Titles have 5 or 6 words at most.**
- **Words a day comes before the chat:** 5, 10, 15 or 20.
- **Making your plan stays inside the chat.** Its progress bar has a **moving light** (shimmer) while it waits on one step.
- **Kai says hi once.** After the learner gives their name, Kai does not greet again (bug: "Hi Hamid" came twice).
- **Swipe lesson** (the coach covers the bottom third, as in V2): "Swipe right: **less review**" and "Swipe left: **more review**" (build 12: "less review" and "more review" are the bold words). The text types in, with a gentle vibration.
- **No widget setup in onboarding** (still true).
- **After the first round:** the **streak card** (O14): only "Day 1 done!" or "Great job!" and the flame. No long text ("You planted your first words, see you tomorrow" goes). The flame moves and the number counts up (0 → 1; later 3 → 4).
- **No commitment page for now** (Hamid, 2026-12-09, build 18 item 118). The page "Keep it going?" (O14b: commit to 5, 10 or 15 days) is removed. After the streak card, Review goes on. (Before: it was asked once, after the first round.)
- **Then the paywall** (none yet; it comes before launch, what is Pro is (open)).

**Every chat (the V2 chat look, everywhere)**
- Kai sits **on top in a header**, animated, with the translation switch. **No Kai icon beside messages** (like Telegram).
- **At most 3 tap answers**, right-aligned above the text box, in **their own color** (not Kai's bubble color). The learner can always type their own.
- **A new Kai message comes with a sound and a gentle vibration** (the Profile switch turns them off).
- **Kai's conversation must be engaging, natural and smooth.** Batch 0 did a first step (see "Kai chat, V3 batch 0" in 7.2, the Kai tab): react first, one question, no lists, no hello mid-talk. More: (open).
- **The Kai tab opens with no typing dots.** Kai's opener is made before the tab opens (preloaded), so the learner sees it at once.

**Review screen layout** (all review pages, practice included, light and dark)
- **Top row:** the progress bar (a bit shorter), and at its end the **streak flame** with the number (beside or under it).
- **Second row, between the progress bar and the card:** **Undo** on the left, the **deck name** in the middle, the **speaker** on the right. Undo and this speaker are **bare icons with no circle** (build 18, Hamid 2026-12-09), the same size and color, so the corner speaker does not look like the round speaker on the card.
- **The deck name** is quiet gray text, not on the card and with no icon: "**Your job interview deck**" (the deck's name + "deck"). It is a link: a tap opens that deck's word list.
- **Speaker on/off:** on = **every card says its own word at the moment it shows** (Hamid, 2026-12-09, build 12: it used to say the word on the swipe, so the learner heard the card that had just left). This holds for word cards and practice cards. Two exceptions: fill the gap stays silent (the word is the answer), and Spell it always says its word (the word is the question). Off (muted) = no word sound when a card shows. One saved setting.
- **The card sits a bit lower.** The swipe help (Hard · Got it · Too easy) has its own room under the card and never sticks to it (V2's layout).
- **Swipe labels** (while the card moves) sit near the **center** of the screen, not in a corner, in **reversed colors** (the color as background, white text), as in V2.
- **"Make a sentence with Kai" is a small round button with Kai's icon.** A tap opens the **Kai tab**; Kai knows which card the learner was looking at and offers: make a sentence, more examples, or any question.
- **Persian and Arabic words are never cut at the top** (a dot of ف was cut): the word line gets enough height. (Hamid sends a picture.)
- **Cards are never empty and never show an error:** a card's content and picture are loaded before it is shown (preloading). (Hamid sends a picture of the error card.)

**Practice (quick checks)**
- **All words get practice, Hard words more,** in the same round and the next round (the round 3 and round 5 rules stay). How much more for Hard: **once in the same round and once in the next round** (batch 0 default, 2026-12-08; 7.2 "V3 batch 0").
- **Each level gets the practice that fits it.** Spell it is good for A0–A1; making a sentence is not. Make a sentence is for higher levels. Batch 0 uses the two types the app has today, by level (7.2 "V3 batch 0: practice type per level"). **Batch 3 (2026-12-08):** Spell it for A0–A2, Make a sentence for B1 and up (7.2 "V3 batch 3: practice types per level").
- **After an answer the practice goes on by itself (build 12, Hamid, 2026-12-09; it replaces "practice answers wait for a swipe").** The result stays about 1 second (a wrong answer 1.5 seconds, so the right answer can be read), then the next item comes. A tap or a swipe goes on sooner. **Make a sentence is the only one that waits:** the learner reads Kai's words and goes on when ready. **The card leaves as a swipe (build 18, Hamid, 2026-12-09):** a right answer flies off to the right, as a Got it swipe (the GOT IT stamp, the green side); a wrong answer flies off to the left, as a Hard swipe (the HARD stamp, the terra side), after the right answer was shown. This holds for every practice type (a good sentence right, a poor one left) and for every way of going on: by itself, a tap, or a swipe in any direction. It is only the look: what is saved is the answer. A skip stays a skip (the SKIP stamp).
- **Practice is mixed with the word cards (build 12, 2026-12-09).** Never two practice items next to each other while a word card can go between them. Never the same practice type twice in a row while the level allows another type. The rules are in 7.2 "Build 12: practice is mixed in".
- **Hints are quiet text, never buttons:** "Swipe to skip", "Swipe to go on" (as on PR5b).
- **Pick the meaning and fill the gap:** no speaker button, not inside the answer options and not after the answer (round 5's play button is gone; Spell it keeps its own).
- **Spell it** (new): the word is heard, never shown. **The tiles are syllables or small groups of letters, not single letters (build 12, 2026-12-09):** happiness is hap · pi · ness. One empty slot per group, and the tiles below with 2 spare groups that look alike. A tap sends a tile flying to the next slot; a tap on it there sends it back. Each move has a light tap and a short sound. A group has 2 to 4 letters. Latin scripts are cut where vowels and consonants meet; other scripts are cut in groups of 2 letters; Chinese, Japanese and Korean keep one sign per tile. A word of up to 3 letters keeps single letters (with 3 spare letters).
- **Make a sentence** (practice, higher levels): no picture, no chat. **The look (build 12, 2026-12-09):** the small title "MAKE A SENTENCE" on top, the word alone and big under it, then a big clear text box. The learner writes or records. Then one small box with Kai's answer. **Kai is not strict (build 12):** a fine sentence, or one with a tiny slip (a capital letter, a full stop, a small spelling slip), gets **"Great!"** and thumbs-up emojis float from the bottom to the top. Only a real grammar problem gets a fix: **one short line with the fix in bold** ("Use **were**, not **was**."). An empty sentence, or one that does not use the word, is wrong. The card never moves on by itself after Kai's answer. **Kai's answer in two parts (build 18, Hamid, 2026-12-09; it replaces "one small box" and the app's own "Great!"):** **the feedback line** is always there, in Kai's own words: short praise in green ("Great! 👍", "Well done! 👏"), or a kind "Next time, …" line in ochre when the sentence was poor. It has no box. **The tip** is a small butter box of its own under the line, shown only when Kai sent one: one short line with the words to change in bold. The thumbs-up float only for praise with no tip.

**End of a round**
- **Round 1 of the day ends with the streak card** (above). **Every later round ends with one round page:** Kai happy, a big **"Great job, Maya!"**, and under it what the round did, **big** (Hamid, 2026-12-09, item 127; before: one small row, "7 planted"): a big seed, the number big under it, a small "**planted**" under that; a big **water drop**, the number big, a small "**watered**". Both happened = the two stand side by side. Only one happened = that one alone, in the middle. **Never a 0**; with nothing planted and nothing watered there is nothing under the title. No other text on the card: no line about the seeds. No "4 days in a row", no progress bar, no undo, no speaker (the streak flame may stay). "**Swipe to continue**" sits **under the card**, as always. No "Next round" button: swipe only. Review stays endless.
- The old RC1, RC2 and RC3 pictures are **one page**. S1 (the streak card in a round) has "Swipe to continue" under the card and no progress bar, undo or speaker. C1 (commitment in Review) is gone.
- **How the app does it (batch 3, 2026-12-08):** the streak card shows on the first round card of the day from a 2-day streak (with a 1-day streak the round page shows); its week row is Monday to Sunday, the days of the streak up to today with a flame, today with a ring. With no name yet the title is "Great job!". RC4a and RC4b are the same page with their two lines ("Kai is making your next words." / "Come back in a little while.", "All done for today." / "See you tomorrow.") and no swipe. The round page uses Kai as the app has it today; the Kai v2 plant picture comes later. The water drop of Figma stands for watering. A sentence verdict that fails to load keeps the sentence in the box to send again (nothing changed on the server).

**Too easy and too hard**
- **"All words are hard"**: Kai asks if it should make them easier, the same way as for "too easy".
- **"Too easy":** a friendlier message (build 18, 2026-12-09: it comes after 20 new words with a clear sign, not after round 1 any more). Kai is watching and will adjust **the next 10 cards** (never "10 words" or "20 words"). The learner's answer is casual: "Cool, I'll keep swiping", not just "OK".
- **The plan is not changed.** Only the cards get easier or harder. Content is **a bit easier** in general. How it works (batch 0, 2026-12-08; 7.2 "V3 batch 0: too easy / too hard"): the next 10 new words change, not the decks. Kai's message: see "Kai notices the level" in 7.2. Its numbers (build 18, 2026-12-09): the last 20 swipes on new words, with 8 Too easy and at most 2 Hard, or 10 Hard; never before 20 swipes; quiet for 7 days after Kai spoke (7.2 "Kai notices the level").

**Decks tab** (copy and behavior from this file; the V3 picture shows the look)
- **Top band:** title **"Your plan"**, and the goal line big and in a nice font at the end of the text ("Ready for your interview on January 20"). "Your next 1,000 words" goes. Nothing takes 2 lines. Under the progress bar: the plants with their counts and the legend (New · Learning · Mastered).
- **When the list scrolls**, the band shrinks to the small progress bar (with a smooth animation). The shrunk band has no "Add your own deck".
- **"Add your own deck"** button at the top (it opens the Kai chat). The gray strip "Edit / your decks 44" goes: the number of decks, the filter text and **Edit** sit **one line lower, on one row**, not next to that button.
- **Deck rows:** no squares. A **progress bar only for a deck that is started**; a deck not started has no bar.
- **Deck page:** each word shows its plant beside it.
- **"Loading" never sticks** on a deck's type: it shows what it has.

**Profile:** "Your memory" shows the 6 plants with the same legend (New · Learning · Mastered).

**Widgets**
- **Lock screen widget:** the word, its meaning, the word's plant. No small Kai next to the word, no squares. **No dots** under the meaning, on any widget, iOS and Android (Hamid, 2026-12-09: they were left from the old squares and mean nothing now).
- **Home screen widget:** the **word's own picture** (not an icon).
- **The widget shows the word fast** (today it takes 5 to 6 seconds, also during setup): the app sends the words and pictures ahead.
- **How-to page (iOS):** the step video is a **landscape** video in each part. An **Android widget video** is made too (today only iOS has videos).
- **Web: no widget setup at all.** Every page is checked for iOS, Android and web; pages or parts that do not apply on a platform are removed there.
- **Where hard words show, by platform (Hamid, 2026-12-12).** iPhone: the **lock screen** (and the home screen). Android: the **home screen only** (most Android phones have no lock screen widget). Web: **no widget at all**. No text, stamp, picture or Kai line promises a place the learner's platform does not have, in any app language. On the web the Hard stamp and the tutorial say only "more review" / "You see it more often.", and intro card 1 (the drawn phone) is left out, so the web has 3 intro cards. Each language uses Apple's own word for the lock screen and home screen on iPhone texts and Google's own word on Android texts.

**Speed:** card pictures and deck data are **preloaded**, so nothing waits on a spinner in a round.

**Dark mode:** a dark color set for every color (Figma variables, mode Dark). It follows the phone. Built 2026-12-08 (V3 batch 7): the colors are set when the app starts; when the phone switches mode while the app is open, the app starts again in the new colors. Word pictures and other pictures keep their own light paper. The web app stays light for now.

**Before launch** (must be in before the App Store release)
- **Ask for an App Store rating** (the in-app review prompt). We have none today. When and how often to ask: (open). Only after a good moment; never fake reviews (section 9).
- **PostHog** (behavior): decided and built 2026-12-09 (Hamid, item 119). The app sends events from every important place: onboarding steps, the plan, swipes, rounds, practice answers, Kai, decks, the widget, errors. Only in release builds. The person is the guest id. Never sent: what the learner typed, their name, sentences, Kai's lines, tokens, the text of a word (words go as ids). The full list and how to ask questions: `docs/events.md`. **Screen recording** (PostHog session replay, Hamid 2026-12-11): on in the iPhone and Android app (not the web), in the same builds. Every text box and every chat bubble is hidden, so what the learner writes and what Kai says never shows. No logs and no network calls. How many sessions are kept is set in the PostHog project (today: all).
- **Sentry** (errors), **Langfuse** (prompts), **evals**: which and how: (open).
- **A daily notification** with one word: decided and built 2026-12-09 (feedback item 121). The rule is 7.4a.
- **Word sound:** ElevenLabs for languages that sound bad today (Arabic and others), after a price check against OpenAI: (open).
- **Template or live plans:** decided, every plan is live (7.1, Hamid 2026-12-08).

### 7.1 Onboarding (Figma page "Onboarding", V2 file)
1. **Intro cards (4, with dots, swipe or Next; 3 on the web, with no lock screen card):** Kai says welcome → your words on your lock screen (home screen on Android) → decks made for you → review by swiping. Card 4 is a moving flashcard (see `docs/v2/behavior.md`).
2. **Languages:** what you want to learn (any language, "Other" = type it) → what language you speak. "What language do you speak?" starts with the **phone's language** picked, when it is listed and not the language being learned (UX review 2026-12-07).
3. **Level:** self-rated (Brand new → Advanced). "Brand new" skips the word test. When the picked level changes the app's language (7.6), **one line under the levels says so** before Continue: "From the next page on, the app is in Spanish, to help you learn. You can change this any time in Profile → App language." (UX review 2026-12-07.)
4. **Word test (3 pages):** tap the words you know → **Your estimate** (one big number). The plan is made for the test's level. **Round 3 (2026-12-05):** when the test lands two or more levels below the self-rating (a page left empty, a wrong tap), it is taken as a slip and the plan follows the self-rating. One level below is believed.
5. **Goal.** A new row "Pass an exam" leads to **Which exam?** (IELTS, TOEFL, GRE, Cambridge, Other). No interests page.
6. **Words a day:** 5, 10, 15 or 20 (20 added in V3, Hamid 2026-12-08). It comes before the chat. It can be changed in Profile.
7. **Chat with Kai:** your name → **2 to 4 short questions** (Kai decides how many): the job or what they study; **the goal question, always asked** (round 2, 2026-12-03): what they want to reach with the language in the next 3 to 6 months, in Kai's own words for this learner; a date they must be ready for (only for exam, travel, moving and work goals, only when their goal has a day, and Kai never pushes for one); and what they want to learn first. Tap options only when most people would pick one; open questions have none. Kai uses the strongest model here. Kai does not ask for or discuss the level.
8. **Making your plan:** a box in the chat with 5 or 6 steps. **Round 3:** one of them is "Checking the words fit your level": before a learner sees a deck, every word is checked against their level, and a word that is too easy is swapped for a harder one (`docs/vocab-engine.md` 2.6). Its title and steps are one line each: in the learner's own language while the chat's translation switch is on, in the learned language while it is off (7.6). The same holds for the plan box, the plan pop-up and their buttons. The server picks the best template for the level and goal and tailors it. **The first deck is the most personal one:** what the learner asked for, at their level. If they asked for nothing, the template is used as it is. **The first 2 decks follow what the learner typed** (content test 2026-12-10, decided for Hamid by the lead session): their answer to the goal question, what they want to learn first, what their date is for. "Talk with my neighbours" starts with talking with neighbours; "read The Economist and talk about politics" starts with politics and news. Their job comes after: a job deck is the 3rd deck or later, unless they typed nothing else.
9. **Your plan is ready:** a box in the chat with the plan's numbers (decks, words, words a day), the first deck, and "Show the plan". No typing from here.
10. **The plan pop-up** (the Decks tab look): only an X to close, and "Let's practice your first deck".
11. **First round:** 10 words of the first deck, full screen, with a 5-step tutorial on the first card (tap, Hard, Got it, Too easy, Undo) and exactly 2 quick checks.
12. **Review home.** Onboarding ends here.
- **No paywall and no trial screens in V2.** Everything is free for now; what becomes Pro is decided later.
- **No widget setup in onboarding** (the learner would have to leave the app). A card on Review home asks for it, and Profile has a fixed row.
- No sign-in during onboarding. The learner starts as a guest.
- **Every plan is made live** by the model for that learner, in every language, English too (Hamid, 2026-12-08, after the blind test in `docs/v2/template-vs-live-2026-12-08.md`). In a blind test of 10 English learners, live plans beat template + tailoring on lesson structure, personalization, level fit and usefulness (4.14 vs 2.94 of 5, preferred in 9 of 10). The cost: "Making your plan" takes about 85 s instead of 40 s, and a plan costs about $1.20 in AI calls instead of $0.40. The English templates (7.7) stay in the repo, unused by the live server.

### 7.2 Tabs: My plan · Practice · Kai
**Changed 2026-12-12 (build 20, Hamid; `openspec/changes/b20-practice-tab-names`):** some learners mixed up Decks and Review and looked for a practice button inside a deck. The tabs are now **My plan** (was Decks) · **Practice** (was Review) · **Kai**, same order and icons. Only the names change: the addresses stay (`/decks`, `/review`, `lockwords://review`), so widgets and reminders already on phones keep working. Every text that named a tab says the new name, in every language. **A floating Practice button** sits at the bottom of My plan (above the iOS tab bar) and of every deck page; it opens the Practice tab, never "this deck only" (practice follows the plan's order). The lists keep room so their last row scrolls above it. It is hidden in Edit, while there is no plan (loading, error, "Make my plan"), and while a word's card is open. Older lines below that say Decks or Review mean My plan and Practice.

**Translation divider (Hamid, 2026-12-09, build 12):** with the translation on, a thin line sits between Kai's line and its translation, in every chat (Figma O10b, K-chat). It replaces V3's "no line between".

**Text is never cut (Hamid, 2026-12-09, build 12):** no text may lose the top of its letters, in any language (Persian lost the dots of ف and the top of آ). Every text gets a little room above its first line.

**Kai chat, V3 batch 0 (Hamid, 2026-12-08):** Kai says hello **once**: the day's opener is Kai's only hello, and Kai never says hello in the middle of a talk (no hello when the chat had a message in the last 12 hours). The Kai tab opens with **no typing dots**: the app reads the chat and the day's opener ahead, and the opener shows at once. Every new Kai message comes with a soft sound and a gentle tap (also in Kai's message after a round). The translation switch is **one switch** for every screen: a change on Profile or in Kai's message shows at once in the Kai tab. The translation line under a bubble shows **no emojis** (they are on the line above). Kai's voice: short warm lines, first a reaction to what the learner said, at most one question (the last line), no lists. In the onboarding chat Kai's first question comes with no second "Hi NAME".

**Changed 2026-12-05 (V2 round 5, Figma page "Kai tab · round 5"):** the third tab is **Kai** (a chat bubble icon). Kai's chat is that tab: no pop-up, no Close. **Profile** is a round button at the top right of the Kai tab and opens the Profile page with a back arrow. The translation switch sits at the top left. The text box says "Ask Kai or add a word…". The round Kai button on Decks is gone. When Kai has something to say after a round, the Kai tab icon has a **red dot** and a green line on top of the chat ("Kai has a message for you" · "Show message") opens it. Every deck picture sits in a thin frame with round corners (the line color), on Decks and at the top of a deck page.

**Changed 2026-12-02 (V2, Hamid):** three tabs, **Decks** on the left, **Review** in the middle as the main tab, **Profile** on the right. There is no New words tab and no Progress tab. Kai's chat opens from a round Kai button that floats on the Decks tab.

**Changed 2026-11-16:** v1 has no Speak tab. **My words moves into the tab bar** in Speak's place, as the **Progress** tab (chart icon, `Icon/24/graph`). There is no My words button in the top bar any more. Speak comes back as a tab in a later version.

**Fonts for every language** (decided 2026-11-25, Hamid): Latin text uses Mona Sans. The Arabic script (Persian, Arabic, Urdu) uses **Vazirmatn** at the same weights. Every other script (Russian, Greek, Chinese, Japanese, Korean, Hebrew, Hindi, Thai and more) uses the phone's own font for that script at the same weight. One rule in code: `apps/mobile/src/theme/script-font.ts`.

**Every Kai chat (onboarding, New words, Use it)** (added 2026-11-24 and 25):
- **Translation switch in every chat, with one behavior** (Use it added 2026-11-25). The switch sits at the top right with the learner's language code. Kai speaks the language picked in onboarding (the learned language or the learner's own). When Kai speaks the learned language, each Kai line has the same line in the learner's own language under a thin divider; the switch shows or hides those lines. The choice is one saved setting for all chats.
- **Voice in the text box.** A mic sits in the box. Tap it: the box becomes a recorder, like Telegram: X on the left throws the recording away, the wave of the voice moves in the middle with a clock, Stop on the right ends it. The words land in the box as text; the learner can change them, then sends. A recording stops by itself at 90 seconds. The sound is kept nowhere.
- **Two languages only.** The learner speaks the language they learn or their own. The model is told both; if it hears a third language, the recording is written once more as the learner's own language.
- **The text box grows** with its text up to six lines, then scrolls inside.
- The red dot on the Practice tab (new words wait there) is a small dot on the icon.

**My plan (Figma page "Decks"; the tab was called Decks until build 20):** the learner's plan. A floating **Practice** button at the bottom opens the Practice tab (build 20).
- **Top band (green):** "Your next 1,000 words" (the number is the plan's size, see the next line), the count ("360 of 1,000 words"), a progress bar, and **one sentence for this learner** ("Grow your English to C2.", "Ready for your IELTS on 14 March.", "Talk with clients without stress."). It is written from **their answer to Kai's goal question, the goal picked before the chat, the level and the date**. It never uses what they want to learn first: that only shapes the first decks (round 2, 2026-12-03). No date from the learner = no date in the sentence.
- **The number on the band is the plan's real size** (decided at the V2 join, 2026-12-02; **exact since 2026-12-08**): the words of all decks in the list, without spare words and "Too easy" words, **not rounded**. The garden under it counts the same words (one plant per word), so its six numbers always add up to the band's number (the walkthrough of 2026-12-08 saw "500 words" over a garden of 495: the band was rounded to the nearest 50). A brand-new learner's plan says, for example, "Your next 547 words" and "10 of 547 words". The number follows the plan when decks are added or removed. It is never under the learned words, so the bar can always be full.
- **A word counts** toward that number once it was swiped Got it or Hard. "Too easy" words do not count. We do not wait for mastery: the bar moves from day one.
- **A gray strip** under the band: "Your decks · 40" and **Edit**.
- **Deck rows**, edge to edge: a square picture flush to the left, the deck name, "20 words · 12 learning", and a chain of squares, one per word. **A word that was never reviewed is gray; it turns green with its first review** (light to dark by level), so a deck that is not started is all gray (changed 2026-12-03). No ticks, no locks.
- **Order:** "Random words · <month>" decks first (single words the learner added; 30 words each, then "<month> 2"), then the plan in order. An own deck goes right after the deck in use. The plan can be longer or shorter than 1,000 words. **A0 and A1 plans are about 470 words** (40 small decks of 10 to 15): they stay that size, and the band shows the real number ("Your next 470 words") (Hamid, 2026-12-08).
- **Edit:** drag a row to change the order; swipe a row left to remove it. When edit mode opens, one row slides left once to show Delete. Decks that are started cannot move.
- **Every deck row has a picture, always** (Hamid, 2026-12-03). A deck of a template shows its template picture: one picture per deck title, drawn once and kept with the server. A tailored deck that kept its topic shows the same one. A deck that is only this learner's (a new topic from tailoring, a deck from a Kai plan change, an own deck, a plan in a language with no template) shows **the closest ready picture at once**, picked by the words of its title and its word list; then its own picture is drawn in the background and takes that place. If the drawing fails, the closest picture stays. A single-word deck shows its first word's picture, and the closest picture until that is ready. Nothing here makes "Making your plan" wait.
- **Only the next two decks are prepared** (meanings, pictures, quick checks, sound). The server prepares them in the background when the learner gets close. Every other deck is a skeleton: its name and words.
- **Deck page:** the words of the deck. In a prepared deck a tap on a word opens **its card alone, back side only**, with an X (no flip, no swipe). It is **the review card's back side: the same component, the same size, the same ratio and the same picture crop**; only the "Make a sentence" button is not there (changed 2026-12-03). In the list, the square of a word that was never reviewed is gray. In a skeleton deck no card opens. Swipe a word left to remove it. No "start this deck" button: a deck starts when its turn comes, or sooner if the learner moves it up. **Build 20:** a floating **Practice** button at the bottom opens the Practice tab (the round in plan order, not this deck only). **One line under the deck's name says so** (UX review 2026-12-07): "Its words come to you in Review, one round at a time, in the order of your plan. Want them sooner? Move this deck up in Edit on Decks."
- **After the plan's words are learned,** Kai offers the next plan, one level up.
- **Kai** (round 5: the Kai tab; until round 5 a round button on Decks that opened the chat with an X). There the learner can **change the plan** ("too easy, make it harder", "more phrasal verbs", "no travel"), make their **own deck**, **add a word**, or **ask a question**. Plan changes touch only decks that are not started, and Kai says what changed in a small card (new decks, decks made harder, decks with other words, removed decks, and the line that started decks did not change), with the options "Change something else" and "Show my plan" (it shows the Decks tab). A change takes about half a minute; Kai says it is working on it. The chat opens with Kai's short bubbles and three options: Change my plan, Make my own deck, Add a word (V3, at most 3 tap answers; a question is typed). Own deck, single word and questions work as in V1 (below). Everyone can change the plan for now. **When Kai has something to say** (it noticed that the new words are too easy or too hard; batch 0, 2026-12-08), the Kai tab has a **red dot** and the line on top of the chat opens that message: Kai speaks about the next 10 cards, and the plan never changes (see "Kai notices the level"). The same message is behind the line "Kai has something to say" on "All cards done".

**Kai chat rules kept from V1** (they now live on the Kai tab):
- **Kai is an agent with memory.** Kai knows the learner's level, goal, interests, their words and the chat history, and saves what the learner says about themselves. Kai never asks for the goal; Kai may guess it.
- **Kai does not always offer decks.** Kai can praise what the learner practiced, talk about one of their words (meaning, use, culture), or lead them to Review. Kai offers deck ideas when the learner asks, or when they practiced and need new words. Always around the learner's words and level, and brief.
- **Deck ideas:** three at a time, as cards with **Generate**. On the first visit Kai asks before showing them. A made deck is **in the word list at once** (no "Add to My words" step). Kai then says it is in Review, the **Review tab gets a red dot**, and the options are "Let's practice" (Kai takes them to Review after one second) and "Make another deck".
- **My own deck:** the learner says what they need; Kai asks at most one short question with tap answers, then shows the deck card. No form.
- **Single words:** Kai answers "How do I say…?" with a word card (word, sound, meaning, example) and the button **Add to Random words · December** (V2: the deck is named by its month, as on the Decks tab). It is a deck for single words from the app or daily life. It takes 30 words; then "Random words · December 2", and so on (a removed word frees its place). **Every single word gets a picture (2026-11-25):** the word is saved at once, its picture is drawn in the background in the same style as deck pictures and shows on the card when it is ready (about 15 seconds). If the picture fails, the word stays, with no picture.
- **Questions:** free language questions. Kai only helps with language learning.
- **Three options when the chat opens (V3, Hamid 2026-12-08: at most 3 everywhere):** Change my plan, Make my own deck, Add a word. "Ask a question" is typed (V2 had it as a fourth option). They are tap answers, not fixed buttons: after the learner's first message Kai's own options take their place.
- **Translation:** every Kai message has a translation under it (a line, then smaller text). One on/off button next to Kai. It starts **on for A0 and A1** learners and **off from A2** (V2, 7.6; the learner's level, not the deck's). On: messages and deck titles show a translation. Off: none do. **Every Kai chat has this button (2026-11-23):** the onboarding chat shows it from Kai's first line (the app knows the learner's language by then), and it is the same saved choice as here. A line Kai says in the learner's own language has nothing under it.
- **Onboarding chat language (decided 2026-11-20):** Kai's first lines are in the learner's own language. After the learner picks a chat language, Kai uses it; in the learned language each line has the learner's-language line under it.
- **Language:** Kai speaks the language being learned, also when the learner writes in their own language. Kai speaks the learner's language only when they ask. A1 and A2 learners are told they may write in their own language.
- Text only for now. A photo of a word comes in a later version. Free limits on this page are not decided yet.
- **Deck size:** the first deck in onboarding has 10 words. A deck made here has **10 to 30 words**; Kai decides the number for each deck (Hamid, 2026-11-17).

**Practice (Figma page "Review"; the tab was called Review until build 20):** the main tab. One round: the words due today, then today's new words.
- **V2 changes (2026-12-02), they win over older lines below:**
- **Build 12, copy and translations (Hamid, 2026-12-09, feedback item 106):** in each language the app uses **one word per thing** (deck, word, Review, round, plan, planted, watered, the streak as "N days in a row", Got it, Hard, Too easy, My words), speaks to one learner with the friendly "you" where the language has one, and names the lock screen and the home screen as the iPhone does in that language. Buttons stay short. A translation fixed by hand is kept (`npm run i18n:check` passes it).
- **Build 12, decks and speed (Hamid, 2026-12-09, feedback items 92, 104, 105):**
  - **Deck page: one line of text at most above the word list.** The paragraph on how the words come is gone. The one hint line stays ("Tap a word for its card · swipe left to remove", or that Kai is making the cards), always on one line.
  - **No loading line or spinner where we can load ahead.** The plan and the words of its first three decks are read when the tabs show and when the app comes to the front, and kept in memory. The Decks tab and a deck page draw at once from what was read last and read again in the background; a read that fails keeps what is on screen. A spinner for a short wait (the end of a round) shows only when the wait is longer than 0.7 s.
  - **When AI fails the app falls back cleanly.** A card with no picture (none was made, or it cannot be loaded) shows the word's own plant, big, on its cream circle, never an empty box with a grey icon. A word not planted yet shows the mound of ground. A picture that takes longer than 3 seconds shows the plant while it loads and takes its place when it comes (build 18). The mic that cannot write what was said says so and what to do ("I could not write that down. Type it, or try again."), in the app's language. A word with no sound file is said by the phone's own voice (as before). The server writes one log line for every AI call that fails while a learner waits (`ai failed: <what>`, the learner's id, the error; never what they wrote or said), next to the lines for background jobs.
- **Build 12 (Hamid, 2026-12-09, feedback items 90, 91, 96, 97). This wins over the older lines below on the day's end, confetti, taps and sounds:**
  - **The end of the day shows two things, big** (the "All done for today. See you tomorrow." screen and the day's last round card): the words **planted** today (new words) and the words **watered** today (reviewed). A big seed with a big number and a small "planted" under it; a big water drop with a big number and a small "watered" (a drop since item 127; it was a watering can). **Only what happened is shown, never a 0**: with no new words there is only the watered side. The numbers are the server's (`today.planted`, `today.watered`); a word is one or the other, by its first swipe of the day, and a new word that was Too easy is not planted. It is lively: each side pops in, its number counts up, the seed hops and the drop falls a little. Reduce Motion: no movement. **Every round card shows its round the same way** (item 127, 7.0 above): the same two big sides, with the round's numbers, never a 0.
  - **Confetti always comes with a sound.** The sound belongs to the confetti itself: a right answer (the bright two notes), a round card (the chime), a big celebration (the longer chime).
  - **The streak card and the Day 1 card** get the longest confetti (about 2.6 s, two waves, each piece turns over as it falls; the still confetti picture of the Day 1 card is gone, it looked frozen), a **celebration sound of about 1.5 s** (the chime runs up and rings), and a short roll of three taps.
  - **More taps and sounds, and better sounds.** All sounds are soft bell notes now (like a small marimba), not plain tones. New: a card that turns gives a light tap and a soft knock; a wrong answer has two gentle low notes with its warning tap; every main button and every picked option gives a light tap. All of it is off with the "Sounds and vibration" switch, and silent when the phone is on silent.
- **Round 5 (Hamid, 2026-12-05; docs/v2/round-5.md parts B and C). This wins over the older lines on confetti, buzzes and sounds:**
  - **Gentle feedback.** A swipe: a light tap, no sound. A right quick-check answer: a success tap and a short bright sound. A wrong answer: a soft warning tap, no sound. The round card: a medium tap and a short chime; a big celebration: a success tap and a longer chime. Kai's new message (in every chat, and each tutorial step): a very light tap and a soft "pop". A button that adds something: a light tap. Only gentle taps (iOS light and soft), never a long buzz. Our own short sounds (under 0.4 s); no sound when the phone is on silent (the word's own sound is still heard on silent).
  - **Profile → "Sounds and vibration":** one switch, on by default, kept on the phone. Off: no taps and no sounds. Reduce Motion does not turn them off.
  - **A right quick-check answer: confetti over the whole screen** (Figma PR5b), about 0.8 s, in six bright colors (green, yellow, orange, pink, blue, purple; Figma variables `confetti/*`). It never takes a touch and never slows the next item. Reduce Motion: none. The round card's confetti uses the same colors.
  - **No play button on pick the meaning or fill the gap** (V3, 2026-12-08; 7.0 "Practice"; it replaces round 5's play button, Figma PR5). Neither check has a speaker, not on the card and not in the options, before or after the answer. Fill the gap gives no sound either: the word is the answer. The speaker in the top bar is the on/off switch for the word sound when a card shows (Hamid, 2026-12-09: pick the meaning and Make a sentence say their word as they show, like a word card). Only **Spell it** has a play button, because there the word is heard and never shown.
- **Round 4 (Hamid, 2026-12-05; docs/v2/round-4.md part A), the round-4 app. This wins over every older line in this section:**
  - **Review is always the stack.** No Start screen, no "All cards done" screen, no Continue button. Opening the tab shows a card. The server's list is cut into **rounds of 10 to 15** items (a list of 15 or fewer is one round; a longer one is cut into as few rounds as can be, of even size). **No cut makes a round under 10 (Hamid, 2026-12-09, item 128: "every round has at least 10 cards"): a list of 16 to 19 items is one round** (it was two rounds of 8 to 10). A practice check that a Got it adds can make a round one or two items longer. Words made while a round is open wait for the next round. **A few of them (fewer than 10: a spare word of a Too easy word, a word from Kai) are never a round of their own:** after the round card the server's next round opens, and it holds them; only when the server has no next round are they the round. **A word tapped on the widget** with fewer than 10 of today's cards behind it (none when today's round is done) sits on top of the server's next round, so the round card does not come after 1 to 3 cards. The app's number is `ROUND_MIN` (`apps/mobile/src/review/rounds.ts`).
  - **The round card** is the last card of every round (Figma RC1 to RC4b): Kai, "Round done", what this round did as the app counted it (new words, words reviewed, practice right of all; the practice row only when there was practice), the streak line from 2 days ("🔥 4 days in a row"), and "SWIPE TO CONTINUE". A swipe in any direction or a tap goes on. No Undo on it. With nothing more today it says "Kai is making your next words. Come back in a little while." or "All done for today. See you tomorrow." and cannot be swiped. On the round that used up today's new words it says **"Done for today ✅"** as its title, "You learned all your new words for today. Practice more if you like.", and "SWIPE TO PRACTICE MORE" (UX review 2026-12-07; before: "That's all the new words for today. Now we practice."). **One exit only** (walkthrough 2026-12-08, Figma V3 RC): no "Done for today" button; the swipe or a tap goes on, and leaving is just another tab.
  - **Confetti on every round card.** A **big celebration** (more confetti, Kai's streak pose, a short buzz) on the first round card of the day, on a streak of 3, 7, 14, 30, 60 or 100 days (shown on the first round card of that day, with the number big), and each time the learner's learned words pass a multiple of 50. Reduce Motion: no confetti.
  - **Only the progress bar** shows how far the round is: no "N words left". The streak card in the middle of a round is gone; the streak is on the round card.
  - **Coming back** (another tab, Make a sentence, a restart) opens the same card or the same round card. The widget page that was open shows what opened it again. After a restart while the learner read Kai's message in the Kai tab, Review shows the same round card again.
  - **After the round card**, in this order: **Kai's message** when Kai has one the learner has not read (build 18, item 114: **the app opens the Kai tab** and Kai says the message there; no page of its own, no pop-up; back on Review the round goes on. Once per message: a message that was read and not answered waits in the Kai tab), then the **widget setup card** (once a day, while the widget is not set up; its X or the widget page goes on), then the next round.
  - **Kai's message is a talk in the Kai tab** (Hamid, 2026-12-09, build 18 item 114; before: its own chat page, Figma KM1 to KM3). Kai types, then says the message in the tab's chat, with its answers as options. The one answer of a message that only tells ("Cool, I'll keep swiping 👍") goes back to Review by itself. After yes or no, Kai's reply shows and **"Back to Practice"** is the option under it. The learner can also type.
  - **The Kai button's coach** (build 18, item 117): the first time the back of a card shows the round Kai button, a small green coach beside it says **"Tap Kai to ask about this word"**, with a green ring around the button. Once per install. It never takes a touch (the card is still turned and swiped), it goes with the card, and it does not show in the first round's swipe lesson.
  - **Rate the app** (Hamid, 2026-12-09, item 120; `openspec/changes/b18-rate-prompt`). The app asks for a rating with **the phone's own prompt** (Apple's, Google's), never with a screen or a question of our own. It asks only at a happy moment: **about 3 seconds after a round card came** (its confetti is over), in the Review tab, when **all** of these are true:
    - The round **went well**: at least 60 % of it was good, of at least 5 words and answers. A word is good when it did not come back as Hard; a practice answer is good when it was right. No swipe or answer of the round got "Could not save".
    - The learner has finished rounds on **at least 3 different review days** (the review day changes at 04:00), and today is **not the install day**. So it never comes in the first session.
    - We asked **at most once in 60 days**, **at most 3 times in 365 days**, and **never twice in the same app version**.
    - The learner is still on that round card (no swipe on, no other tab, the app in front), and the phone says it has a prompt. TestFlight builds and the web never ask.
    - The phone has the last word: Apple shows its prompt at most 3 times in 365 days and may show nothing; Google has its own limit. We count our ask, not what the phone showed. A round card that opens again (a restart, coming back to the tab) never asks. What the phone keeps for this is cleared by Delete account and a fresh install.
  - **Review home:** Kai, one headline with two numbers ("10 new words + 4 to review"), the deck the new words come from, and Start. No plan band here. After today's words the next deck starts by itself.
  - **New words per day:** 5, 10 or 15 (the learner's choice): the new words of the first round of the day.
  - **Continue (round 2, 2026-12-03; it replaces "Learn 5 more words"):** "All cards done" has one main button, **Continue**. It starts the next round, again and again. A next round holds **practice of the round before** (one quick check for every word of that round that was swiped Got it or Hard, or answered; Hard words first) mixed with **5 new words** in plan order (a spare word that took the place of a Too easy word comes first): about 2 practice checks, then a new word, and so on. Each Continue adds 5 new words to the day.
    - **Practice per word and day:** a word has two quick checks (pick the meaning, fill the gap). On one day it can be practiced with each of them once; the type it did not have today comes first. A word that had both today is not practiced again that day.
    - **Practice never moves a word up.** A right answer changes nothing (a word still moves once a day). A wrong answer is the same as Hard: stage 1, back tomorrow, on the lock screen. A skip changes nothing; the word does not come back as a card and is not practiced again that day.
    - **No new word is ready** (the next deck is still being prepared): the round is practice only. With no practice left either, "All cards done" says "New words are being prepared" and has no Continue button.
    - After the first round of the day, Review home shows "Continue" in place of "Start".
    - **Never a round of 1 or 2 (round 3, 2026-12-05):** a round that starts (the first round of the day, or Continue) has **at least 10 items**. When the due and new words are fewer, practice checks of words the learner has seen are added, **Hard words first**, up to 10. Only when there is nothing to practice at all is a round shorter (a learner on day 1 has their new words). A round left in the middle is not filled up again: it just goes on.
    - **Every round has at least 10 cards (Hamid, 2026-12-09, item 128; he saw the round card after 2 or 3 swipes).** The number is one constant on each side (server `MIN_ITEMS`, app `ROUND_MIN`). A next round that is still short after its practice (the day's check types run out round by round) gets what is missing **the way an extra round is made (7.5): early reviews and new words in turns, about half each**, also past the day's cap. A word that is in the round already is not added. **Late new words** (the spare word of a Too easy word, a word from Kai, a deck made meanwhile) that come after today's own round was done are not a round of their own: they are the first new words of the next full round. The day's own round keeps the day's number of new words: it is filled with practice only, so a learner with 5 words a day has 7 items in the very first round (5 words and the 2 checks). A learner who has fewer than 10 things in all gets what there is, in one round.
    - **More practice in the same round (round 3, 2026-12-05):** every word swiped **Got it** gets one practice check later in the same round, after at least 3 other items. This is how "easy" words get practice. The practice rules above hold (right changes nothing, wrong is Hard, two check types per word a day). Too easy does not change. The learner's very first round keeps its exactly 2 checks.
    - **Swiped words come back (round 5, 2026-12-05; it replaces "practice of the round before" and the mix above):** every word swiped **Got it** or **Hard** (or answered) in a round comes back **once in the next round**. **Hard:** its word card again, and a practice check when it has a check type left today (at least 3 items later). **Got it:** a practice check; its word card when no check type is left today. A word card shown again is practice: Hard on it is a Hard, Got it and Too easy change nothing. The next round starts with the words that come back (Hard first), then the new words, then the fill; it holds at most 15 items (what comes back is never cut). When nothing comes back and no new word is ready, practice of today's words goes on while one has a check type left.
    - **New words per day (round 4, 2026-12-05):** at most **20 new words a day, or 2 × the learner's words a day if that is more** (the first round of the day counts). After that the next rounds are **practice only**, Hard words first, while a word seen before can still be practiced. The round card then says "Done for today ✅" (see the round card above). No new word ready because the next deck is still being made: "Kai is making your next words. Come back in a little while." Nothing at all left: "All done for today. See you tomorrow." **Since 2026-12-09 (item 107 follow-up, 7.5 "Extra rounds"):** when practice runs out the next round is an extra round (new words past the cap, mixed with early reviews), so "nothing at all left" is only true for a learner with no planted word and no new word ready.
    - **V3 batch 0 (Hamid, 2026-12-08): every word gets practice, Hard words more.** A word swiped **Hard** now also gets one practice check later in the same round (at least 3 items later), like a Got it word. Then it comes back in the next round as above (its card again, and a check of the other type). So a Hard word is practiced once in the same round and once in the next round. Too easy gets none. The learner's very first round keeps its exactly 2 checks. Undo of the Hard swipe takes its check back too.
    - **Build 12 (Hamid, 2026-12-09; it replaces "V3 batch 0: a quick-check answer waits for the learner"): after an answer the practice goes on by itself.** Right: the result stays about 1 second. Wrong: 1.5 seconds. Then the next item comes. A tap or a swipe goes on sooner (the quiet line still says "Swipe to go on"). Make a sentence waits for the learner.
    - **Build 12: practice is mixed in (Hamid, 2026-12-09; it replaces every "at the end" and "first" order of practice above).** In every round the server sends, and for every check the app adds after a swipe:
      - **Never two practice items next to each other** while a word card can go between them. The practice checks are spread over the places between the word cards. The word cards keep their order. Only when a round has more practice than places do two practice items meet, at the end.
      - **Never the same practice type twice in a row** while the level and the word's stage allow another type (an A0–A1 word at stage 2 has only "pick the meaning"). The types take turns. The check added after a Got it or Hard swipe takes a type other than the one that waits most in the round.
      - What stays: a Hard word's card comes before its check, with at least 3 items between them. The check added after a swipe comes at least 3 items later.
    - **V3 batch 0: practice type per level**, with the two check types the app has today (no new screens yet). The type of a check is picked by the word's stage; the level says where fill the gap starts:

      | Level | Pick the meaning | Fill the gap |
      |---|---|---|
      | A0, A1 | seed to stage 2 | from stage 3 |
      | A2 | seed and stage 1 | from stage 2 |
      | B1 and up | seed | from stage 1 |

      **Practice shows early (Hamid, 2026-12-09, item 107 follow-up: "practice must show early, maybe less but they exist at the first user's impression").** Words grow slowly now (7.5), so **every type starts one stage earlier** than before (the table had: A0–A1 stage 1 to 3 then 4, A2 stage 1 and 2 then 3, B1 and up stage 1 then 2), and **a seed has its own practice: pick the meaning.** What a new learner meets: the very first round has 2 practice items (pick the meaning after the 3rd word, fill the gap near the end); on day 2 the seeds are due and one in three comes as pick the meaning; every later round adds a practice item after each Got it or Hard. So day 1 and day 2 have a little practice, later days more.

      A word that had one type today gets the other one next, as before. From B2 the meaning options are in the learned language (as before). **Build 18 (Hamid, 2026-12-09, item 112): every option of pick the meaning is 5 words at most** (we ask the model for 4). A longer option is never cut: a long wrong option is left out, and a long right one (a card's meaning can be a whole sentence) is said again in a few words by the model, which sees the card's meaning, so the short form is the same sense. Fill-the-gap sentences are a bit below the learner's level: every other word is easier than the word itself. **Every other word is at or below the learner's level** (walkthrough 2026-12-08: an A1 sentence had "piel" and "alas"): a second model reads every gap sentence, names the words above the level and writes the sentence again; a sentence that is still too hard is left out and the word keeps its pick the meaning. Spell it, hear and pick, and make a sentence come with the V3 design.
    - **V3 batch 3: practice types per level (Hamid, 2026-12-08: Spell it for A0–A2, Make a sentence for B1 and up).** Each level has a ladder; a check takes the last type whose stage has come:

      | Level | Pick the meaning | Spell it | Fill the gap | Make a sentence |
      |---|---|---|---|---|
      | A0, A1 | seed and stage 1 | stage 2 | from stage 3 | – |
      | A2 | seed | stage 1 | from stage 2 | – |
      | B1 and up | seed | – | stage 1 and 2 | from stage 3 |

      (One stage earlier since 2026-12-09, item 107 follow-up. It was: A0–A1 stage 1 and 2, 3, from 4; A2 stage 1, 2, from 3; B1 and up stage 1, 2 and 3, from 4.)

      **B1 and up get Make a sentence from the first days (walkthrough 2026-12-08: a B2 learner got none in 4 rounds).** A practice answer never moves a word, and the stage of Make a sentence is about 10 days away. So from stage 1 (a sprout; it was stage 2; **never a seed**: the heavy type comes after the light ones), **one word in three gets Make a sentence first** in place of fill the gap (picked by the word, so it is the same all day), and **a word that had another type today gets Make a sentence next**, before pick the meaning.

      A word that had one type today gets another type of its level next. **Spell it** is right with the same letters (capitals and spaces do not count, accents do). **Spell it only for items of 1 or 2 words** (content test 2026-12-10, decided for Hamid by the lead session: an A2 learner was asked to spell "Nice to see you again"). A longer item gets the other types of its level instead. **Make a sentence** is judged by Kai's sentence judge in a short form. **Build 12 (2026-12-09):** Kai is not strict. A fine sentence or a tiny slip is "Great!", with no fix. A real grammar problem is still right, and gets one short line with the fix in bold (`tip`) and the whole sentence said right (`fix`, for older apps). Only an empty sentence, one without the word, or one that cannot be understood is wrong (a Hard, like every wrong answer). **Build 18 (Hamid, 2026-12-09, items 110 and 111):** Kai's answer has two parts, shown apart. **The feedback line:** short praise ("Great!", "Amazing!", "Well done!"), or a kind "Next time, …" line when the sentence was poor. **The tip:** a small box of its own, only when really needed: one tip, short, to the point. Kai is not a strict teacher. **From B1 everything Kai writes in a practice is in the learned language**, never in the learner's own (a strong English learner got Persian: no chat language was saved for them, and that read as "own language"). Both are only for an app that shows them (it says so with `X-Practice: 3`); an older app keeps the batch 0 table above.
    - **V3 batch 0: too easy / too hard changes only the next 10 cards (Hamid, 2026-12-08; replaces the plan change of step 2 below).** When Kai starts watching after "Yes, too easy" (or "too hard"), the server takes the learner's **next 10 new words** in plan order that they have not met (after today's round, which may be on the phone already). Each gets one **harder** word (too easy) or **easier** word (too hard) for the same deck and situation. The card keeps its place in its deck; its back, its checks, its picture and its sound are made again. A word with no good swap keeps its card. Decks, deck titles, their order and the plan never change. It runs in the background; nothing waits for it. Kai's lines and buttons for this belong to Kai's notice (session b0-kai).
  - **Kai notices the level (V3 batch 0, Hamid 2026-12-08; it replaces the round 2 two steps).** **Build 18 (Hamid, 2026-12-09, item 115: "only ask when the swipes clearly show it"; it replaces the numbers below).** The server looks at the learner's **last 20 swipes on new words**, and never at fewer: Kai cannot speak before 20 new words. **Too easy:** 8 or more of the 20 were Too easy **and** at most 2 were Hard. Got it is the normal case and is never a sign. **Too hard:** 10 or more of the 20 were Hard. Only real swipes on new words count: no practice answers, no quick checks, no swipes taken back with Undo, no tutorial. Swipes older than 14 days do not count, and swipes made in a quiet time do not count after it. **Kai never speaks twice in a short time:** after the message, whatever the answer and however the watch ends, Kai is quiet for 7 days. The watch after it is still the next 10 new words. **Batch 0, as it was:** The server counts the swipes on **new words** in windows of **10 (one round)**. **Easy:** 4 or more of the 10 were Too easy. **Hard:** 5 or more were Hard. **Too easy:** after the round Kai tells, friendly, that she is watching and will make the **next 10 cards** a bit harder ("These words look **easy** for you 😄 I'm watching, and I'll make your next **10 cards** a bit harder."), with one casual button: "Cool, I'll keep swiping 👍". **Too hard:** Kai asks the same way: "Shall I make your next **10 cards** a bit easier?" · "Yes, easier please" · "No, I like a challenge". Kai never says "10 words" or "20 words". **The plan never changes:** only the next 10 new words change ("V3 batch 0: too easy / too hard" above; Kai's notice starts it when the watch starts: too easy when the message is seen, too hard on "Yes, easier please"). After the next 10 cards the watch ends; with the same sign still there Kai is quiet for 7 days, and after a no too. The learner sees it as a line with Kai on "All cards done" ("Kai has something to say") and a dot on the Kai tab.
    - **Round 4 (2026-12-05), for the round-4 app (the builds that are out keep the round-2 flow above):** step 1 only **tells** ("I see these words are **easy** for you. I'm watching your next **20** words. If they are still easy, I'll make your decks fit your level." · one option "OK 👍"); opening it starts the watch. Step 2, after the next 20 new words with the same sign, **asks** ("Your words are still **easy** for you. I want to make your decks **harder** to fit your level. Shall I?" · "Yes, change them" · "No, keep them"). Yes: the plan changes (only decks that are not started) and Kai shows the "What changed" card. No: Kai is quiet for 7 days. A question opened 3 times and never answered closes as a no. The learner can also type: the text goes to Kai's plan chat with the message as context, and in step 2 it counts as the answer. The message shows between rounds only (docs/v2/round-4.md B).
  - **Swipes:** → **Got it** (up one stage) · ← **Hard** (back to stage 1, comes back tomorrow, goes to the lock screen) · ↑ **Too easy** (the word leaves the deck, and one of the deck's 5 spare harder words takes its place). The stamps say GOT IT · LESS REVIEW, HARD · GOES TO YOUR LOCK SCREEN (on Android: HOME SCREEN), TOO EASY · A HARDER WORD COMES (round 3, 2026-12-05: Got it never names a number of days; the server's spaced repetition decides them and they change). After a Too easy swipe a short note, "Too easy: a harder word takes its place.", shows over the bottom of the card for about 2 s, so the learner knows it worked; Undo takes it away (walkthrough 2026-12-08; Figma has no frame for it).
  - **Undo** is a button under the progress bar, on the right.
  - **"Use it" is now called "Make a sentence".** How it works did not change.
  - **Quick checks:** some items in a round are a test, not a swipe card. **Fill the gap:** a sentence with a blank and 2 options, no picture, the word not shown. **Pick the meaning:** the word and 3 options, in the learner's language up to B1 and in the learned language from B2. At most 1 in every 3 items among the words due today (round 2, 2026-12-03; it was 5), only for a word marked Got it the last time. Right: up one stage. Wrong: the same as Hard. **Any swipe skips it** (the stamp says SKIP): nothing changes and the word comes back as a normal card. Kai says nothing after an answer.
  - **Widget card:** Review home shows a green card on top: "Put your hard words on your lock screen", "Set up the widget". It goes away for good once the app finds a Lockwords widget on the phone (iOS tells the app which of its widgets are there; the app checks when it opens and when it comes back) or after the second X. The first X hides it for 2 days, then it comes back once (2026-12-05, `widget-added-check`).
  - **Round 3 (Hamid, 2026-12-05):** **A round left in the middle opens where it was**, also after the app was closed or the phone restarted: back on Review, the round is on screen at the next card, no Start screen. This holds until the round is finished, all day; the next day a new round starts. The phone keeps the open round; the server stays the truth (items it no longer has are left out, new words join at the end). **"N words left" counts every item left**, words and quick checks, practice included (one item on screen = one fewer; this replaces Figma O12a, which counted words only). **A quick check's text is never cut:** one theme type step smaller, at most two, then more lines. **A right quick-check answer gets a short burst of confetti** over the card's top, 0.45 seconds (it ends before the card moves on), in the theme's colors; none with Reduce Motion.
- **Start screen** (changed 2026-11-25): Kai goes through flashcards (its `reviewing` animation), "N cards due today", under it only the time like "~2 min", and the "Let's start" button right under the text.
- **A round that is open stays open** (changed 2026-11-25; round 3, 2026-12-05): the learner can go to another tab or out of the app, or close it, and come back to the same card, with the progress bar where it was. Words made meanwhile join at the end of the round. The next day a new round starts.
- **The card** (changed 2026-11-24 and 25): the picture takes half of the front and 42 % of the back. The level square sits on the first line of the word. The word takes one line, or two for a long phrase, **never three**; a word is **never cut in the middle**: the font gets smaller instead. The swipe labels are frames with their note inside (V2 names and notes: see "V2 changes" above).
- Card front: picture, level square, word, sound. Back: meaning or translation, example, **Use it**. Learners in the top level band (B2 and above) get the **meaning in the language they learn**; everyone else gets the translation (decided 2026-11-20).
- Swipes: → Easy (up one stage) · ← Hard (back to stage 1 + goes to the lock screen) · ↑ I know it (never shown again, can be restored).
- **Use it** is on **every card, always** (changed 2026-11-25; before, from Stage 3). It is a short Kai chat: write or say a sentence with the word → thumbs-up, then short kind feedback. **No score.** Pronunciation is never scored. Closing it (X or "Next card") goes back into the round; after a good sentence the word is done for today. **An example Kai gives is always new** (round 2, 2026-12-03): never the example on the back of the card and never one Kai gave for that word before, in this chat or an earlier one.
- **Undo:** right after a swipe, "Undo" takes that one swipe back (decided 2026-11-20). Bringing back older "I know it" words comes with the Progress tab.
- **Streak:** a day counts when at least one word was swiped. The streak card shows once a day, after half of the round, from a streak of 2 days.
- **All cards done** screen with today's numbers: words, minutes, one level square per word, and Easy / Hard / Know it counts. **Changed 2026-12-03:** it has one main button, **Continue** (it replaces "Learn 5 more words"). Continue opens the next round: practice of the round before, then 5 new words. Above the button the screen says "You finished this round. Continue to practice these words and learn 5 new ones." (changed 2026-12-03; the old line "You reviewed every word due today. New reviews will be ready tomorrow." stays only when there is no Continue). The learner can do this again and again. A practice item looks like every quick check; a skipped one does not come back as a card. When nothing is ready (the next deck is still being prepared and nothing is left to practice), the screen says "New words are being prepared." and has no button. When Kai has something to say, a line with Kai shows here ("Kai has something to say"); a tap opens the chat. On Review home, "Continue" takes the place of "Start" once the first round of the day is done.
- The tab bar stays visible during a round. Only the very first round (the onboarding practice) is full screen.
- **No sounds in v1**, only the speaker button (decided 2026-11-20). The speaker says the word at once, also on the first tap (the voice is loaded when the card shows), and the button gets darker while it is pressed (2026-11-25).
- When today's cards are done, new words join by themselves (all of them, oldest deck first).

**Profile (Figma page "Profile"):** replaces Progress.
- **You:** name, "Learning English · speaks Spanish", level, words a day.
- **Your goal:** its own box, one or two lines, with Change.
- **Settings:** Languages · Words a day · App language · Lock screen widget (how to set it up) · Translations in chat · **Daily word reminder** (a switch, build 18, 7.4a; not in the web app) · Sounds and vibration. No voice choice in this version.
- **Account:** Save your progress (log in; hidden for now, see section 8) · Delete account (section 8). No subscription row.
- **Your memory:** a diagram of spaced repetition: five stops with longer and longer gaps (1 day, 3 days, 1 week, 2 weeks, then mastered), a green square per stop that gets darker, the **number of words at each stop**, and three totals: **New · Learning · Mastered**. "Mastered = in your long-term memory."
- **Log in page:** one illustration, "Log in", "So you never lose your progress.", and the three buttons.
- Gone with Progress: the meadow, the words map, the Today / In 3 months switch, "My words". Words are seen inside their decks.

### 7.3 Kai chat rules (every chat screen)
Copy the onboarding chat. Check the Onboarding page in Figma before designing a new chat screen.
- No page title. One big animated Kai in a **Kai header** at the top. Messages scroll under it. Kai changes pose with the chat.
- **No small Kai avatar circles**, not in the top bar and not next to messages.
- Kai talks in **separate short bubbles** on the left, with emoji and **bold** key words.
- Before every Kai message, three gray dots show for about one second. Several messages come one by one, each with its dots.
- Options are shown only when they help: none (an open question like a name), one, or a few. Never a long list.
- When the choices are fixed, show **tap answers** (stacked on the right, above the text box) with the hint "Tap an option, or type your own". Free questions (like the name) are typed.
- Deck flow: deck card + Generate → same card while generating → deck widget (tap to open the words; Kai does not print the word list) → "Shall we practice?".

### 7.3a The Kai tab (round 5, 2026-12-05; server part built by R11)
Rules in `docs/v2/round-5.md` part A, API in `docs/v2/contract.md` 13.
- **Kai speaks first, once a day.** The first time the tab opens on a review day, Kai writes one opener with the fast model. The kinds take turns: a fun fact about one of your words → a quiz (3 meaning buttons) → praise with real numbers (needs 5 learned words) → a question about your day with one of your words → "Which is right?" (2 sentences, one wrong) → a culture point → "make a sentence with …" (a word due today, Hard first) → fill the gap (3 word buttons) → picking up your last talk → "did you hear a new word today?" (with "A word for my job"). On day 7, 30, 100, 200 and 365 of a streak, Kai celebrates the streak instead. A kind that cannot be made is skipped. If the model fails, the server makes a quiz itself (Hamid, 2026-12-07).
- **Openers are personal** (Hamid, 2026-12-07): Kai knows your goal, job, interests, streak, its notes and your last talk, and starts with the content, not "Hello, NAME" (the name every other day at most).
- **"Quiz me" is a quiz in the chat**, not a trip to Review: 3 meaning buttons, then right or not, "Another quiz" and "Practice now" (Hamid, 2026-12-07).
- **Kai talks at your level** (Hamid, 2026-12-07): A0 gets one tiny line in the language you learn and the rest in your own (Kai answers in your language when you write it). A1 lines have 10 words at most, A2 and B1 15. B2 is free. C1 and C2 get real depth (register, collocations, word history, texts), few emoji and no childish praise.
- **Kai remembers your last talk**: the chat shows Kai where a new day starts, so it can pick up yesterday's question.
- An opener that was never answered is gone the next day (its lines leave the chat). An answered one stays.
- **Every Kai reply in the tab ends with a question or 2 to 3 buttons.** When the model gives neither, "Tell me more" and "Quiz me" are added. When Kai asks for a sentence, the added buttons are "Show me an example" and "Skip this word". After a word card on a word the learner has, they are "Use it in a sentence" and "Quiz me". When Kai takes the learner to Review or starts a plan change, nothing is added: the app moves on (Hamid, 2026-12-07, after the Kai chat review).
- **A sentence Kai asks for counts like a Got it**: once a word a day, only for a word that could be swiped today. A tap on a button is not judged. A bad sentence changes nothing, and Kai asks again.
  - Only a **try** is judged: the text has the word (or a form of it), or 3 words or more in the language being learned. A greeting, a thanks, "later", an emoji or a line in the learner's own language gets a normal answer, and Kai keeps asking (Hamid, 2026-12-07).
  - The ask ends with the day: the next day the learner's first text is a new talk.
- **How Kai talks in the tab** (Hamid, 2026-12-07, after the Kai chat review): Kai never says it added a word (the learner taps "+ Add to my words"). Kai offers practice at most once a chat, and never puts the English word "Practice" in a line of another language. Kai writes only in the learned language or the learner's own, never a third one. A long answer (C1, C2) is cut at the end of a sentence, never lost. A quiz answered without a tap on a meaning (👍, "ok") is never called right. Fun facts are only facts Kai is sure of. **Kai says "yesterday" about practice only when the learner really practiced on the day before** (their own review day); otherwise "today" or "recently" (content test 2026-12-10: a learner who had started minutes before was told "You practiced a lot yesterday"; decided for Hamid by the lead session).
- A word card on a word you already have says "In My words" from the start.
  - "Have" means a deck the learner can study now. A word that is only in a later deck of the plan (not started yet) does not count: adding it moves it. It goes to Random words now and leaves that plan deck, which is one word shorter (no refill). So a word is never learned twice. (Lead, 2026-12-06.)
- The dot on the tab (walkthrough 2026-12-08: the dot was always on): **only a real unread message gives it**, that is Kai's message after a round that the learner has not opened yet. Today's opener gives **no dot**: it is made ahead every day, so its dot showed all the time and people learned to ignore it. A message is read once it was on screen; a question Kai asked (too hard) loses its dot then, even before it is answered. The answer that follows is a new message.
- Counted for us (not shown): tab opened, opener shown, opener answered (tapped or typed), word added (from the opener or not), deck made from Kai's idea, a teaching moment. `scripts/kai-events.ts` prints the counts.
- **Several phrases asked for at once** (Hamid, 2026-12-09, build 18 item 125). "Give me four phrases to say I feel sick", in any language the learner writes or says it in: Kai gives exactly that many at once, in the same table (three when no number is given, 10 at most). A phrase, an expression or an idiom is a word like any other. Kai never asks first "want that?" and never puts several phrases in one bubble with slashes. An app that shows one card only gets the best phrase and "Another way to say it".
- **Several words at once** (Hamid, 2026-12-09, build 12 item 93). When the learner names 2 or more words to keep (for example 5 said by voice), Kai answers with **one table**: one row per word, the word and its meaning only, and one **"Add all"** button. Kai's line over it asks "Here are your 5 words. Shall I add them all?". 10 words at most; a word named twice shows once; a word the learner has says "In My words" in its row and is not added again. One word still gets the word card. An app that cannot show the table (build 12 and older) gets one card, for the first word.
- **A word card never ends with a full stop** (content test 2026-12-10, decided for Hamid by the lead session): Kai may give a short everyday sentence as a card ("My car broke down"), but its final full stop is taken off, the same rule as deck cards (7.8). A question mark or "!" stays.
- **Kai teaches what you can do here** (Hamid, 2026-12-09, item 94). The two buttons above the text box are gone. Kai says it in the chat, at natural moments:
  - "Did you know you can **add your own words**? Tell me one you'd like to learn", with the chips "A word for my job" (when Kai knows the job), "Surprise me", "Maybe later".
  - "You can make a **deck** on any topic. Which topic?", with the chips "Travel", "Food", "My work".
  - The learner's answer goes to Kai: a word gets its card with "Add to my words", a topic gets a deck card with Generate.
  - **When** (the server decides): only for a learner who **never** added a word of their own (or never made a deck of their own). The lesson is **the day's opener**, in place of that day's kind; the kinds go on the next day where they were. Never on a streak day. Adding a word comes first. **At most one lesson in 2 days**, the **same lesson again only after 14 days**, and **3 times at most**.
  - **Day 1** (Hamid, 2026-12-09): the learner's **first opener is always a lesson**. The app asks for it right after onboarding, so they hear it on their first day. The 2 days do not count there: it comes even when Kai brought a lesson up in a talk just before (then it is the other lesson). It is one of the 3 times.
  - **Once the learner did the thing, Kai never teaches it again** (Hamid, 2026-12-09), however few times it was taught. Done means: they added a word of their own (a word in a Random words deck, also one removed later), or they made a deck of their own (a deck outside the plan that was generated, also one removed later).
  - The lessons are in **Kai's plan** too: in a talk, when a lesson is allowed, Kai may bring it up itself at a calm moment (never in the middle of a question, a quiz or a sentence). It counts like the opener's, so the next opener does not repeat it.
- **Kai is one chat, with a memory** (Hamid, 2026-12-09, item 95). The onboarding chat, the Kai button on a card, the Make a sentence chat, Kai's message after a round and the Kai tab are **one thread**. The Kai tab shows all of it in order, and Kai reads all of it.
  - The **onboarding chat** joins the thread when Kai has asked its questions: Kai's questions, the learner's answers, Kai's last line.
  - The **Kai button on a card**: Kai's line about the word ("Let's look at **negotiate**. What do you want to do with it?") is saved with the card's word chip, and Kai knows which word it is.
  - A **Make a sentence** talk on a card: Kai's ask (once per talk), the sentence, Kai's feedback.
  - **Kai's message after a round**: the message (once), what the learner tapped or typed, Kai's reply.
  - **What Kai remembers on every turn**: the answers of the first chat (job, what they want to reach, their date, what they wanted to learn first), its own notes, the newest 20 lines of the one thread with the place each was said in, **what it asked before** (its last 5 daily openers, answered or not, so it does not ask the same thing again soon), **how the learner behaves** (days practiced this week; Got it, Hard and Too easy this week; how many openers they answer and whether they tap or write; words added and decks made of their own), and **what it already taught**. From this Kai gets one-line hints: many Hard swipes = be encouraging; mostly taps = give options; likes to write = ask open questions.
  - Kai never reads this back as a list. It only talks better because of it.
- **In the app (R12, Figma KT1 to KT4, D1):**
  - **Nothing above the text box** (build 12, item 94). The two gray buttons "+ Add a word" and "+ Make your own deck" are gone: Kai teaches both in the chat (above).
  - Under every word Kai explains: **the add-word card** (build 12, item 93). It shows the word, its meaning and a big green **"Add to my words"** button, as wide as the card and as tall as a main button. Added: the same card says "Added to My words. You will see it in your next round." A word the learner has: "In My words", no button.
  - Several words: **one table** in a card, one row per word (the word, its meaning, a check when the learner has it), and one big **"Add all"** button. Added: every row is checked and the card says "Added to My words. They come in your next round."
  - The Kai button on a card: Kai types, then its line about the word shows, with the word chip. What the learner says next goes to Kai with that card. When the chat is read again, the chip shows under Kai's first line of each talk about a card.
  - A deck Kai made shows alone as a card: its framed picture place, the name, "20 words · all new" and **Open deck**.
  - **"+ New deck"** is the last row of Decks (a dashed green frame, "Make your own deck with Kai"). It opens the Kai tab with "Make your own deck" started: Kai types first, then asks "What should your deck be about?".
  - **Kai types first** (Hamid, 2026-12-09, build 18 item 116): every time the app sends the learner to the Kai tab ("+ New deck", Kai's message after a round, the Kai button on a card), Kai shows the typing dots, then **one** line with the pop and the soft tap, then that line's options. (Before: the line showed at once.)
  - A sentence that counted shows a green line under Kai's answer: "negotiate counts as today's review".
  - Each new Kai bubble comes with a soft tap and a short pop, in every chat. **Profile → "Sounds and vibration"** turns both off.

### 7.4 Widgets (Figma page "Widgets", v1 frames; iOS, and the home screen widget on Android)
**Changed 2026-11-25 (Hamid).** What iOS allows: `docs/widget-limits.md`.
- **The widget has one job: show the learner their hard words.** Nothing else is on it: no other words, no number of cards.
- **Lock screen:** a rectangular widget (the word, its meaning, five squares, Kai) and an inline widget (word · meaning next to the date). One tint, no color. No circular widget: a circle is too small for a word.
- **Home screen** (built 2026-11-25): a small and a medium widget in full color. Both show the label HARD WORD, the word, its meaning, five green squares for the look, and Kai in color. The medium one also shows the example sentence with the word in bold, and the word's picture with a small Kai at its corner; a word with no picture gets a big Kai. They follow the phone: light, dark, and one color on a tinted or clear home screen. A long word gets smaller letters and keeps Kai. A meaning or example in Persian, Arabic or Hebrew is aligned to the right.
- **Every hard word gets the chance to be seen 5 times.** iOS never tells an app that a person looked at a widget, so a "look" is a slot of **30 minutes** on the widget. A word has had its turn after **5 looks**. Looks are counted from 07:00 to 23:00 on the learner's clock. Up to 6 hard words take turns, so one word comes back about every 3 hours. When every hard word had 5 looks, the list starts again with the first word. A word swiped Hard again starts at 0 looks.
- **The word changes every 30 minutes, day and night** (Hamid, 2026-12-03: "the word is stuck for a while … show the hard words in a loop"). From 23:00 to 07:00 the hard words still take turns, but a night turn is **not a look**: the squares stay as they are. Before, one word stayed on the widget the whole night. With one hard word only, that word stays and its squares and Kai's pose change.
- **A long word or meaning gets the room** (Hamid, 2026-11-25): on the lock screen, a word over 12 letters or a meaning over 14 is shown with no Kai, so the text has the whole width.
- **Five squares** on the widget show which look it is. **Kai changes pose with every look** (waves, rests, thinks, speaks, cheers), because a widget cannot animate.
- Looking never changes a word's level. The server makes the plan; the app only carries it to the widget.
- **The how-to page (iOS, 2026-12-05, Hamid; `widget-guide-page`):** two parts, "Lock screen widget" and "Home screen widget". A part shows a short step video (English only, landscape, still pictures with big short text, muted, in a loop) and a big button, "Set up lock screen widget" / "Set up home screen widget". The button moves the video to a picture in picture window, so the learner can follow it while they do the steps; a line under the button says the next move ("Press the side button, then hold your lock screen." / "Swipe up to go home, then hold an empty spot."), because iOS does not let an app close itself. No step list on the page, no "I set it up". A widget that is on the phone shows a big green box with a tick ("Lock screen widget is set up") in place of its video and button; with both, two green boxes and no video. Android keeps the drawn phone and three steps.
- **A tap opens Review with that word as the first card.** A word that is due today is a normal card. A hard word that is not due today (it was swiped Hard today and comes back tomorrow) is a **look card**: flip, sound and Use it work, a "Next" button goes on, it cannot be swiped and its level does not change.
- With no hard words the widget says "No hard words · Swipe left in Practice". The app gives the widget the server's plan for 48 hours and repeats it after that (the same words in the same order), so the words take turns for **7 days** without the app being opened (2026-12-03). If the app was not opened for 7 days the widget says "Open Lockwords · for your hard words".
- v1 widgets are **see + open only**. No answering on the widget.
- **Android** (added 2026-11-25): one home screen widget with the same rule: hard words only, 5 looks per word in 30-minute slots, Kai's pose follows the look, a tap opens Review on that word. It is 2 by 2 cells (the small look: label, word, meaning, five squares, Kai); made 4 cells wide it shows the medium look with the example sentence. Light and dark follow the phone. **Android phones have no lock screen widgets**, so there is none there, and the one-time screen after the first round says "Hold your home screen, tap Widgets, then add Lockwords." Not on Android yet: the word's picture on the medium widget.
- The web app has no widgets.
- The web app in any window (2026-11-25, Figma page "Web"): under 600 px it looks like the phone; from 600 px it is one centered column; from 1024 px the three tabs are a side bar on the left. Onboarding, Use it and deck pages are one centered column with no side bar. On a wide window the review card's keys are named under the card. It can be added to a phone's home screen. Kai and the meadow move as on the phone.
- The web app and a reload (2026-11-25): a reload in the middle of onboarding starts onboarding again (as a restart of the phone app does); a reload on Use it opens Review; an address that does not exist opens the app's start.
- The web app with a real keyboard (2026-11-25): in a chat box **Enter sends** and Shift+Enter makes a new line. In a review round **Space or Enter flips** the card, **← is Hard, ↑ is Know it, → is Easy**, and Backspace (or Z) takes the last swipe back. The mouse drags the card like a finger.

### 7.4a The daily word reminder (build 18, 2026-12-09, feedback item 121)
Hamid: "a daily 'Do you remember this word?' with a word from the next deck the learner likely doesn't know, or a word recently swiped Hard. High level = in English; low level = in their own language." He left the timing and the limits to us.
- **One notification a day, never more.** Title: "Do you remember this word?". Body: the word, nothing else (the meaning is behind the tap).
- **At 19:00 on the phone's clock.** Never between 22:00 and 08:00. The learner cannot change the hour yet.
- **Not after practice:** a learner who finished a round today gets none today. A reminder that is due while the app is open is not shown.
- **Which word:** the server decides (`docs/v2/contract.md` 5b). Words swiped Hard (newest first) and words not met yet of the deck in use and the next deck (the hardest first) take turns, a day each. No word twice in a week.
- **The language** of the title is the app's language (7.6): the learner's own for Brand new and Beginner, the learned language for everyone else, and Profile → App language wins. The word is never translated.
- **Scheduled on the phone, not sent by us.** Expo push and Firebase are blocked for many learners. So the app schedules the next 7 days itself and makes them again each time it starts, comes to the front, or a round ends. A learner who does not open the app for more than 7 days gets none after that, until they open it again.
- **We ask at a good moment, once.** Never on first open and never after the very first round. After the 2nd finished round, or after a round finished on a later day, Kai asks on the round card: "Can I send you one word a day, so you don't forget it?" with **Yes, remind me** and **Not now**. Only a yes shows the phone's own question, so "Not now" does not use it up. After any answer we never ask again by ourselves.
- **Profile → Daily word reminder** turns it on or off at any time. On asks the phone's question when it was not asked. When the phone blocks notifications, the app says they are turned on in the phone's Settings.
- **A tap opens Review on that word,** as a tap on the widget does.
- **Delete account** cancels every waiting notification.
- iOS and Android. The web app has no reminder.

### 7.5 SRS (owned by the server)
**Rewritten 2026-12-09 (Hamid, feedback item 107: "SRS and plant growth").** This is the only rule. The older lines it replaces are named at the end, so there are never two truths.

**A word is either not met yet, or planted.**
- **Not met yet (unseen):** the learner never swiped it. It has no plant. It is a new word.
- **Planted:** the first Got it or Hard plants it, as a **seed**. From then on it has a stage, 0 to 5: seed, sprout, young plant, bud, flower, full bloom.

**How a word grows**

| Stage | Plant | Waits, then comes back |
|---|---|---|
| not met yet | none | — (comes as a new word, at the learner's pace) |
| 0 | seed | 1 day |
| 1 | sprout | 3 days |
| 2 | young plant | 7 days |
| 3 | bud | 30 days |
| 4 | flower | 30 days |
| 5 | full bloom (mastered) | 90 days |
| Too easy | — | never (can be restored) |

- **First Got it or Hard on a new word:** it is planted as a seed and comes back the next day. No jump: a new word never starts higher than a seed.
- **Remembered** (Got it, a right quick check, a good sentence) on or after its day: the word grows **one stage** and waits the time of its new stage. A word grows once a day at most. Full bloom stays full bloom and comes back every 90 days.
- **Hard or a wrong answer:** the word **stays at its stage**, comes back **tomorrow**, and is a hard word (lock screen). **Two misses in a row on different days:** it goes **down one stage**, never below seed. Every second miss in a row goes down again (the 2nd, the 4th, …). A Got it ends the row. Two misses on the same day count once.
- **A hard word stops being hard when it is remembered twice in a row.** The first Got it after a miss keeps it on the lock screen; the next one takes it off.
- **Too easy:** the word leaves the deck. It is not planted, not counted as mastered and not counted toward the goal. **A harder spare word takes its place:** for English, the first spare of the deck that is a rarer word than the one taken out; with no rarer spare left, the rarest one left. For other languages (no frequency list yet): the next spare of the deck.
- **A seed that is due is a review word,** not a new word: it uses none of today's new words (5, 10 or 15 a day), and it can come as a quick check like any other due word.
- **Extra rounds always have words (Hamid, 2026-12-09, item 107 follow-up: "if users wish to swipe more rounds, we must always show some words").** When the learner asks for another round and nothing is left for it (no word comes back, the day's new words are used up, no practice type is left), the round is an **extra round** of 10 word cards: **new words from the next decks and early reviews, in turns, about half and half.**
  - **An early review** is the card of a planted word whose day has not come yet, **the nearest day first.** Got it (or Too easy) **changes nothing**: no stage, no new date (the word was not due). **Hard is a Hard** (the same stage, back tomorrow, the miss rules above). An early review that was remembered counts as **watered** today.
  - No word waits → the round is all new words. No new word is ready → all early reviews.
  - **Extra rounds go past the day's cap of new words** (7.2: 20 a day, or 2 × the words a day), because the learner asked for more. Until practice runs out, the rounds after the cap stay practice only, as before.
  - A word met today (swiped or answered) is not an early review today, and a word is an early review once a day. **Only when nothing else is left** (no new word, every word that waits was met today) do today's words come again.
  - So "Continue" always has something once the learner has one planted word or one new word ready.
- **Planted and watered:** a word swiped for the first time is **planted** today; a planted word reviewed today is **watered**. The day's numbers also say how many words **grew** to a higher stage today.
- **A practice** check in a next round ("Continue") never moves a word up: right changes nothing, wrong is a Hard.
- **Words from before this rule** (one-time change of the database): a word at stage 1 to 5 keeps its stage and counts as planted (on the day of its last review). A word at stage 0 is not met yet.

**What the learner sees (app, 2026-12-09)**
- **A word not met yet is not a plant:** it shows a small mound of ground with nothing growing in it yet (build 18: a soft curved mound in the earth colors of the plants; it was a flat dot). The seed is a planted word. (An app talking to a server from before this rule shows a seed for every new word, as it did.)
- **Decks:** the plan's line is "12 planted · 488 to go". A deck row says "12 planted · 8 to go" ("20 words · all new" before its first word). The deck page says "A2 · 12 PLANTED · 8 TO GO", on one line.
- **The garden's legend:** Planted (under the seed) · Growing (under the four middle stages) · Mastered (under the full bloom). It replaces "New … Mastered". The garden counts planted words only.
- **The day's end:** under the day's numbers on the "All done for today" screen of the Review tab, Kai's line: "Come back tomorrow. Your seeds sprout when you remember them." Only on a day with planted words. **Not on a round card** (Hamid, 2026-12-09, item 127: the round card shows only the two big numbers; before, #327 showed the line there too).
- **A word grew:** when a remembered word moves up a stage, a small note shows over the bottom of the card for about 2 seconds: the word's new plant pops up, with "<word> grew".
- **Intro card 4** keeps its times: New words · 1 day · 3 days · 1 week · 1 month · Mastered.

**Still true from before**
- "Easy" is **Got it**; "I know it" is **Too easy** (V2, 2026-12-02). New words enter Review at the learner's pace (5, 10 or 15 a day), not a whole deck at once.
- A good Make a sentence counts like a Got it, **once per word per day**. A weak one keeps the word where it is.
- **Use it is offered on every word, always** (changed 2026-11-25, Hamid).
- After a good sentence the learner can **ask Kai about the word** (a suggested question, or their own). Questions never change the level.
- v1 is online: review needs a connection. The widget still shows the last words it got.
- **A day starts at 04:00 on the learner's clock.** A word is due for its whole day, not from the hour of the last swipe.
- A Hard word does not come back in the same round (2026-11-24).
- A swipe counts only for a word that is in today's round. The server keeps a history of every swipe, and Undo gives a word its whole state back (stage, planted or not, misses, hard).

**Replaced on 2026-12-09 (no longer true):** the old table (stage 1 = 1 day, 2 = 3 days, 3 = 7 days, 4 = 14 days, 5 = 30 days); "Easy on a brand-new card goes to Stage 2"; "Hard sends a word back to Stage 1"; "a hard word stays on the lock screen until it reaches Stage 3"; "new words: no daily limit"; "the spare word is the next one in the deck's list".

### 7.6 The learner's own language (V2, 2026-12-02)
- **App text** (buttons, labels, questions, the intro cards, the tutorial): in the learner's own language for **A0 and A1** (Brand new, Beginner), in the learned language for everyone else. A switch in Profile ("App language") lets anyone change it.
- **Before the level is known** (the first onboarding pages, UX review 2026-12-07): the learner's own language as soon as it is picked; before that the **phone's language**; English when we have no texts for it. (Before: English for everyone until the level was picked, so a Persian beginner saw six English pages.)
- The texts are translated **once**, ahead of time, into **24 languages** with the strongest model, and kept in the app: Persian, Arabic, Turkish, Spanish, Portuguese (Brazil), French, German, Italian, Russian, Ukrainian, Polish, Hindi, Urdu, Bengali, Indonesian, Vietnamese, Thai, Chinese (Simplified), Japanese, Korean, and since 2026-12-09 **Dutch, Hebrew, Malay and Traditional Chinese**. A language outside the list is translated on first need and kept.
- **How a learner gets one of them:** 13 languages are on the "I speak" list of onboarding. Every other one is typed under "Other" ("Dutch", "Nederlands", "עברית", "Bahasa Melayu"), or comes from the phone's language on the first pages.
- **Chinese has two sets of texts** (2026-12-09): Simplified, and Traditional Chinese as written in Taiwan. The list has one "Chinese". A learner who types "Traditional Chinese" (or 繁體中文) gets Traditional. For a learner who picks "Chinese" the phone decides: a phone set to Taiwan, Hong Kong, Macau or to Traditional Chinese shows Traditional, every other phone Simplified. The server names it to the model in full ("Traditional Chinese (zh-Hant, as used in Taiwan/Hong Kong)"), so meanings, translations and Kai's lines come in Traditional Chinese for a learner who typed it. Known gap: a learner who picked plain "Chinese" on such a phone sees Traditional app texts, but the profile holds plain Chinese and the server never sees the phone's language, so their meanings and Kai's lines still come as the model writes "Chinese" (mostly Simplified). Closing it needs an app change.
- **Each language has its own voice** (its `style` in `apps/mobile/src/i18n/languages.json`): the informal "you" where the language has one (Persian تو, Dutch je/jij, Chinese 你); Malay says "anda", as Malaysian apps do; Hebrew uses a form that fits a man and a woman where it can, and the masculine singular where a verb must speak to the learner, as iOS does. The lock screen, the home screen and the widget have Apple's own names in each language.
- **Kai chats** stay in the learned language. The translation switch is in every Kai chat; it starts **on for A0 and A1**. With it on, each Kai line shows the learner's language under it, and each tap option is shown **only** in the learner's language (one line). **One line, never two** (round 2, 2026-12-03): a button, a tap option, a menu row and a status step is one line. With the switch on it is in the learner's own language, with the switch off in the language they learn. Only Kai's spoken bubbles show both. In the onboarding chat this covers "Making your plan" and its steps, the plan box, the plan pop-up and the buttons under the chat.
- **The plan is in the app's language too** (decided at the V2 join, 2026-12-02, after a Persian beginner saw "Ready for Istanbul in March 2027." and every deck name in English):
  - **The sentence on the plan band** is in the app language of the learner: their own language when the app is in it, the learned language otherwise. It changes at once with the "App language" switch. (In the onboarding chat the plan box follows the chat's translation switch instead.)
  - **Every deck of the plan has its name in the learner's own language as well.** While the app is in the learner's own language, the deck rows, the plan box and the plan pop-up of onboarding, the deck page, the word card pop-up and the "From …" line on Review home show that name. Otherwise they show the name in the learned language. A deck with no translated name yet shows the name it has.
  - Both are made when the plan is made (one extra cheap model call at most). A plan made before this rule, and a deck that came without a translated name, get theirs the next time the plan is read. Single-word decks ("Random words · December") keep their own name.
- Persian, Arabic, Urdu and Hebrew: text is right-aligned in this version, and a row of an icon and its text is mirrored. Full mirroring of the layout is tech debt.

### 7.7 Templates and the content engine (V2, server only)
- A **template** is a ready plan skeleton for one journey: about 40 deck names with their word lists and 5 spare words per deck. No meanings, no word pictures. Every deck title of the templates has **one deck picture** in the picture library (`apps/server/templates/pictures/`, 313 titles and 12 general pictures, drawn once on 2026-12-03). **People only when needed** (round 3, Hamid 2026-12-05): a deck picture or a word picture shows a person only when the word or the topic is about people (two people talking, a job, a feeling on a face); everything else shows objects, places, animals, nature or symbols, so deck and card pictures look different from each other. 114 deck pictures were drawn again with this rule on 2026-12-05; word pictures already made stay as they are.
- The first nine, for learners of English: A0→A1, A1→A2, A2→B1, B1→B2, B2→C1, C1→C2 (everyday life), B1→B2 work, B2→C1 work, B1→B2 IELTS. Other exams use the template of the level and Kai adds exam words. More languages come after the English quality is confirmed.
- **How a template is made:** the strongest model writes it, two other strong models judge it for level fit, usefulness and mistakes, a judge decides what to fix, and it is written again until it passes. This happens once per template, not per learner. Hamid looks at the first one before the others are used.
- **Not used for learners since 2026-12-08** (Hamid, 2026-12-08, after the blind test in `docs/v2/template-vs-live-2026-12-08.md`): the live server makes every plan live. The templates and their picture library stay: the stand-in server (local runs, Maestro) still uses them, and they may come back as a guide for the live writer.
- **Per learner:** the server makes the skeleton for this learner (it used to pick the template and tailor it), and then **prepares only the next two decks**: meaning in the learner's language, example, picture, quick checks and sound for each word. Each learner has their own copies for now; a shared copy per word comes after launch.
- **Word sound:** made once on the server with a good voice and kept. The phone's own voice is only the fallback.
- **Limits** (so no learner can make the server call a model again and again; code review 2026-12-02): one plan is made at a time, and it is made again only after a failed try. A deck is prepared once; a failed try waits 10 minutes before the next one, and a deck left half-prepared for 15 minutes is prepared again. Kai changes a plan at most 10 times in 24 hours, one change at a time. "Too easy" then Undo then "Too easy" brings back the same spare word, never a new one. A spare word whose card failed is tried again at most every 30 minutes. **Pictures that failed** (the deck is ready all the same, its words just have no picture yet) are drawn again by themselves after 1, 5 and 30 minutes; after that only when the learner opens the deck or starts a round, at most once an hour; after 8 runs in all, never again. A run that died while drawing is taken again after 15 minutes. **One word's own picture** (a single word, a word that took the place of a "Too easy" word, a word swapped for a harder or easier one) that failed is tried again by itself after 30 seconds, 1, 2 and 4 minutes (2026-12-09). A card still left with no picture in a deck whose pictures are done is drawn again when the learner looks at the plan or starts a round: at most once an hour per card, 10 cards per look, about 2 minutes after the look. **A deck's own picture** (the picture on its row, for a deck that is only this learner's) is drawn at most 3 times, with 10 minutes between two tries; all of a learner's decks that need one are drawn together, 20 on one sheet. After that the closest picture stays.
- **No card stays without a picture** (build 18, item 124, 2026-12-09). A look at the plan (any swipe, any read of the plan) starts the picture of every card the learner can meet that has none, 10 cards per look, one try an hour per card: a word that took the place of a Too easy word, a word Kai swapped in, a card of a deck made with Kai, and the cards of a deck whose picture sheet failed in all its 8 runs.

### 7.8 What goes in a deck (the content recipe, Hamid 2026-12-07)
- **V3 batch 0 (Hamid, 2026-12-08):** a card's front is **a word or a short phrase, never a whole sentence** ("این مادرم است." came as a card: the rules called a phrase "a ready sentence", and A0 decks get 4 phrases in 20). The rules now say so with that example, and the code checks it too: an item that ends with a full stop, or has more than 6 words (A0–A2) or 8 words (B1 and up), is swapped for a spare, like a word that is too easy. **Content is a bit easier:** when two items fit, the easier one; every other word of an example or a fill-the-gap sentence is easier than the item. **Arabic is written with its vowel marks (harakat)** in items, examples and checks (صَبَاحُ الْخَيْرِ, not صباح الخير). Plans made before keep their words.
- **Content a bit easier (Hamid, 2026-12-08):** from A0 to B1 every item is an everyday word or phrase that most native speakers say every week. A topic never makes a hard word right: for an A2 learner looking for a flat, "die Miete" and "das Zimmer" are good, "das Dachgeschoss" and "die Wohnfläche" are too hard. The level judge now also lists items that are **too hard** for A2 and B1 decks and swaps each for an easier one (A0–A1 decks are not judged; the writer rules keep them simple). **B2 too (content test 2026-12-10, decided for Hamid by the lead session):** a B2 deck has no C1 or C2 items: no formal or office words most B2 learners have not met ("remit"), no idioms mostly native speakers use ("be in someone's wheelhouse"). The judge swaps them for a clear B2 item; a job or topic never makes them right. C1 and up are checked only for items that are too easy.
Found with the content eval (`docs/content-eval.md`, `docs/content-recipe.md`). Every deck, in every language and every way it is made (the plan, Kai's changes, "Make your own deck"), follows these rules:
- **Right for the level:** every item is new and useful for this learner. Not too easy, not too hard.
- **Daily-life language:** what people really say and read today. No rare, bookish or show-off words.
- **Four kinds:** word ("tired"), collocation ("make a decision"; a phrasal verb counts as one), phrase ("How much is it?"), idiom ("a piece of cake").
- **The mix per 20 items** (other sizes keep the same shares):

| Level | Words | Collocations | Phrases | Idioms |
|---|---|---|---|---|
| A0–A1 | 14 | 2 | 4 | 0 |
| A2 | 12 | 4 | 4 | 0 |
| B1 | 9 | 5 | 5 | 1 |
| B2 | 7 | 6 | 5 | 2 |
| C1 | 5 | 7 | 6 | 2 |
| C2 | 4 | 8 | 6 | 2 |

- **Beginners (A0–A2):** short, very common words and survival phrases. No idioms, no long items, no "stretch" items. "la compra", "hacer la compra" and "¿Cuánto cuesta?" are good; "la cesta de la compra" is not.
- **Advanced (C1–C2):** mostly collocations, useful phrases and advanced words that are common in talk and the news ("weigh up the options", "on the face of it"). Never show-off words ("perspicacious") or basic words they know.
- **Correct:** right meaning, a natural example of at most 12 words that contains the item, a right and natural translation.
- **Who writes:** OpenAI **gpt-6.2-astra** writes all word content (plans, decks, cards, quick checks, the plan's texts) for every language. If OpenAI fails, **Claude Fable** (the strongest Claude model) writes it, so the learner never waits on an error. **Only the strongest models make content** (Hamid, 2026-12-08): no Sonnet or Haiku for words, translations, examples, meanings, deck titles, the deck plan, Kai's script in another language or the word test. **Content is made when the learner needs it**: the plan's word lists at the start, the cards (examples, meanings, checks, pictures, sounds) of the deck in use and the next two, the rest as the learner moves on. **Claude Fable checks the level**: the checker is always from another company than the writer. **Every deck and every card is checked** (Hamid, 2026-12-08, after the live-plan test): the level judge looks at each deck when it is prepared (before, only the first 3 decks of a plan), and Claude Fable reads every card (translation, example, its translation, meaning) and fixes the ones with a real mistake before the learner sees them. A check that fails or is slow never stops a deck. Kai's chat lines are not word content and stay with **Claude Sonnet 5.5** (Hamid, 2026-12-08, after a blind test of each company's middle model: it tied Gemini 4 Neon for best quality and was about 3× faster at half the cost; `docs/v2/kai-chat-models-2026-12-08.md`). The English templates were written before this rule (by Claude Fable, judged by two models); they stay until they are made again.

---

## 8. Accounts
- Everyone starts as a **guest**.
- **Subscribers:** right after they buy, we ask them to sign in (Apple, Google or email code). If they skip, we ask again **every time they open the app** until they sign in, so they never lose what they paid for.
- **Free users:** stay guests. Signing in is optional (where: (open)).
- Progress syncs across iOS and the web app after sign-in.
- **Delete account** (Profile → Account; it works for a guest too; Hamid, 2026-12-02). A tap asks once: "This removes your plan, your words and your progress from this phone and from our server. It cannot be undone.", with **Delete** in the error color and **Cancel**. On Delete:
  - The server removes everything of that learner in one step: the profile, the plan, the decks and their words, the pictures that only this learner has, the review history, the chat with Kai and Kai's notes, the word test results and the widget's plan. Word sounds stay: they are shared by all learners.
  - The phone clears its saved login, its saved settings and the widget's words.
  - The app goes back to the first intro card, as a new guest.
  - If the server cannot be reached, nothing is removed and the app says so.
- **For now the app is guest only** (Hamid, 2026-12-02): the "Save your progress" row is hidden until log in works, so no button does nothing.

## 9. Free vs Pro
**V2 (2026-12-02, Hamid): everything is free for now.** No paywall, no trial screens, no weekly limits. What becomes Pro (for example plan changes through Kai) is decided after launch. The V1 limits and prices below are kept only as history.

Reviews, swipes, widgets and Progress are **always unlimited**.

| Weekly limit (rolling 7 days) | Free | Pro |
|---|---|---|
| New decks from Kai | 1 | unlimited |
| New words into review | 30 | unlimited |
| Use it practice | 10 | unlimited |
| Kai questions | unlimited (a limit may come later) | unlimited |

- **Pro price:** about **$4.99 / month** or **$29.99 / year**, 7-day free trial. Final numbers: (open), set before launch.
- **Paywall headline:** "No weekly limits". (When Speak ships, we test it as the main reason to pay.)
- Trial: reminder before it ends; cancel in 2 taps.
- The upgrade prompt shows only at the moment of need (a limit is hit).
- Ask for an App Store rating only after a good moment. Never fake or AI-written reviews. **V3 (2026-12-08): the in-app rating prompt must be in before launch** (7.0, "Before launch"); when and how often: (open).
- (open): web app payment provider.

## 10. AI quality
1. Every word is checked against a dictionary / frequency list, plus a second AI check before it is saved.
2. Level must match. A beginner never gets C2 words. The rules and the mix are in 7.8.
3. Every word has pronunciation, in every language.
4. Filter adult and offensive topics unless the user asks.
5. AI keys live only on the server.

## 11. Look and feel
"Paper & Ink, GitHub greens". Full set (variables, text styles, components): Figma pages Foundations and Components. In code: `apps/mobile/src/theme/theme.ts`.
- Calm and flat: white cards on a light gray page, 1px lines, green for actions and for how well you know a word. No gradients. Confetti only for a celebration (a right quick-check answer, the round card), in the six bright `confetti/*` colors (round 5).
- Colors: canvas `#f6f8fa` · surface `#ffffff` · chip `#eff2f5` · line `#d1d9e0` · text `#1f2328` · muted `#59636e` · **button `#1f883d`** · green-text `#116329` · green-bg `#dafbe1` · Hard/error `#d1242f` · Know it `#116329`.
- **V3 (2026-12-08): the "Paper notebook" look** in Figma V3 (variables collection "Paper notebook", modes Light and Dark; Mona Sans, JetBrains Mono for numbers, Caveat for a few hand-written touches). No notebook lines. The V3 colors win over the list above.
- Word levels: **V3 shows a plant per stage** (seed, sprout, young plant, bud, flower, full bloom; 7.0). Before V3: one **level square**, shaded by stage: New `#eff2f5` · S1 `#aceebb` · S2 `#6fdd8b` · S3 `#4ac26b` · S4 `#2da44e` · S5 `#116329`.
- Type: **Mona Sans** (400/500/600). Mono only for numbers and small caps labels.
- Frame 393×852, side margin 20, radius 12 (buttons, cards), 20 (flashcard). Buttons 56 tall. Tap targets ≥ 44.
- Deck progress (V3): **a bar, only on a deck that is started**. No squares. (Before V3: a chain of squares.) Loading = a plain bar.
- Kai art = instances of the **"Kai"** component set in Figma. Never detach it. Kai spec and animation guide: `docs/design/CHARACTER-KAI-V2.html` (the old pixel Kai: `docs/design/CHARACTER.html`).

---

## 12. Open decisions
1. App name (Lockwords is the working name).
2. Success metric targets.
3. Final prices.
4. In v1 or later: daily reminder push, export to CSV, recently deleted, report this card.
5. Where free users can sign in.
6. Web app payment provider.
7. ~~Easy on a brand-new card~~ decided 2026-11-20: Stage 2.
8. Word font: all Mona Sans, or a serif just for the word on the card.
9. (V3, 2026-12-08) When and how often to ask for an App Store rating.
10. (V3) Sentry, Langfuse and evals: which, and how. (PostHog: decided 2026-12-09, `docs/events.md`.)
11. (V3) Word sound: ElevenLabs or OpenAI (price check first).
12. (V3) The practice type for each level with the new V3 types. (Batch 0, 2026-12-08: the two types of today by level, and Hard = once in the same round and once in the next; 7.2.)
13. ~~(V3) A daily notification with one hard word.~~ Decided 2026-12-09 (7.4a). Still open there: the hour as a setting, and another title for a word the learner has not met.
14. (V3) How "too easy" / "too hard" changes the next 10 cards without changing the plan. (Batch 0, 2026-12-08: the next 10 unmet new words get an easier or harder word each, in place; 7.2.)
15. (V3) How to make Kai's chat more engaging.
