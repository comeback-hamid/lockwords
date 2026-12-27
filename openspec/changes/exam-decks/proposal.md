# Proposal: Curated exam decks (IELTS and TOEFL first)

Epic: 8, V3 (`docs/roadmap.md`). Branch `v2`. **Waits for Hamid's yes. Nothing is built.**

## Why
Hamid, 2026-12-23: "For exam deck, you shouldn't create it. You have to research and find the best deck and vocabulary for each exam … have a curated deck for IELTS or for TOEFL, and you just have to adjust for the student level."

Today a model writes the exam decks new for every learner. Two IELTS learners get different words, and nobody has checked them.

## What the research found
The full report with sources: `docs/research/exam-decks-2026-12-23.md`.
- **No exam has an official word list** at these levels. Cambridge has lists only up to B1.
- **The best open base is NGSL + NAWL** (everyday English + academic English). In our small check they cover 96.6% of IELTS Listening samples and 93.6% of TOEFL practice tests. The licence (CC BY-SA 4.0) allows commercial use when we give credit and share our adapted list.
- **Lists we may not copy:** Oxford 3000/5000, OPAL, Academic Vocabulary List, English Vocabulary Profile, Pearson collocations, Magoosh.
- **IELTS** marks collocations and exact topic words. **TOEFL changed on 21 January 2026:** it now has "Complete the Words", so spelling and word forms matter more.
- **GRE needs its own list:** the open lists have only about half of its answer words.
- No list is proven to raise a score. The app must never promise "words that will be on the test".

## What changes
- **One fixed deck set per exam and level**, kept as files in the repo (`apps/server/exam-decks/`). Every learner with the same exam and level gets the same words.
- **First: IELTS and TOEFL**, for three steps: A2 to B1, B1 to B2, B2 to C1. **16 decks per step**, 20 to 30 items a deck. Decks both exams need are shared.
- **The 40% rule stays:** the 16 exam decks are the personal part of a plan of 40. The other 24 decks are generic.
- **"Adjust for the student level":** the server picks the step of the learner's level, skips words they already have or that are too easy for them, and puts a spare in. No model writes or picks the words of an exam deck.
- **A0 and A1:** no exam decks yet. The basic words come first, and only plain words such as "question" and "answer" in the few personal decks.
- **How a set is made (once, not per learner):** choose words from NGSL and NAWL by level and exam theme → add our own collocations and phrasal verbs, checked against Google Books frequency → two judge models check level and correctness → a person reads every deck → the set is saved with the source of each word.
- **Credit:** a line in Profile → About and on the website, and our adapted word list as a public file on the website.

## Out of scope
- **GRE, Cambridge B2 First and C1 Advanced:** next, after IELTS and TOEFL work. Until then they stay as today.
- "Other exam": as today.
- A new "finish the word" exercise for TOEFL (a good idea, its own change).
- Learners of other languages than English.

## Analytics events
`plan_ready` gets `exam_set` (`ielts-b1-b2`, …, or none).

## Figma
No new screen. The credit line on Profile needs one small text.

## Easy mode and other languages
Easy mode: nothing. The words are English; the meanings are in the learner's mother tongue, as on every card.

## Decision for Hamid
**May we use NGSL + NAWL?** The price of the free licence: our adapted word list must be public, so others may copy the list. Our pictures, sentences and app are separate work; the report could not confirm how the licence treats them, so a lawyer should look at that before launch. **Recommended: yes**, and at the same time ask the authors for a licence without this duty. Without it we build our own list from word frequency data, which is slower.
