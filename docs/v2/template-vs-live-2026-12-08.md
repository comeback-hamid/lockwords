# Template + tailoring vs fully live plans: a blind test

Asked by Hamid on 2026-12-08. He decides after reading this. **Nothing in the app changes.**
Script: `apps/server/scripts/template-vs-live.ts` (it calls the app's own plan code; no database, no server).

## The question
Today a learner of English gets a plan made from one of 9 ready **templates** (about 40 decks each), **tailored** to them
(a personal first deck, a new order, titles in their language). Every other language gets a plan made **live** by the
model from nothing. Hamid leans to templates because they give a lesson structure, but wonders if they make plans less personal.

## The two arms
Same learners, same writer (`gpt-6.2-astra`), same content rules (`src/plan/content-rules.ts`), same level check (Claude Fable),
same card writer. Each arm runs the app's real code path (`makePlan` in `src/plan/make.ts`), step by step:
- **A = template:** pick the template → tailor it (`tailor`: first deck, order, titles; one more try, then the template as it is) → code check → level check of the tailored first deck → cards for the first 3 decks.
- **B = live:** the model makes the skeleton (`skeleton`: an outline of 40 decks, then the words 4 decks per call) → code check → level check of the first 3 decks → cards for the first 3 decks.

Not made in either arm (the same in both, and not judged): pictures, word sounds, quick checks, the plan sentence and the titles in the learner's language.

## The learners (10, all learning English)
| Learner | Own language | Level → plan | Goal | Job | Interests | First wish |
|---|---|---|---|---|---|---|
| Laleh | Persian | A0 → A1 | travel (visit family in Toronto) | retired teacher | gardening, cooking, grandchildren | airport, plane, hotel |
| Omar | Arabic | A1 → A2 | moving abroad (Birmingham) | grocery shop owner | football, cooking, his kids | supermarket, market, prices |
| Lucía | Spanish | A2 → B1 | family and friends (host family, Dublin) | biology student | running, indie music, cooking | talking about my day and plans |
| Elif | Turkish | B1 → B2 | work (hospital ward, Manchester) | nurse | yoga, baking, Turkish series | patients: pain, medicine, feelings |
| Arash | Persian | B1 → B2 | IELTS 6.5 (master's in Canada) | civil engineering student | hiking, chess, tech news | Writing Task 2: environment, technology |
| Thiago | Portuguese | B2 → C1 | work (remote US job) | software engineer | video games, cycling, open source | code reviews, stand-ups, decisions |
| Nour | Arabic | B2 → C1 | keep the brain sharp | pharmacist | cooking shows, true crime, travel | TV series and podcasts without subtitles |
| Ayşe | Turkish | C1 → C2 | work (negotiate contracts) | commercial lawyer | sailing, history books | contract negotiations, client emails |
| Carmen | Spanish | C1 → C2 | keep the brain sharp | architect | architecture, novels, politics | books and the news |
| Darius | Persian | C2 (top plan) | moving abroad (London) | product manager | stand-up comedy, basketball, cooking | small talk, jokes, sounding natural |

The app has no "interests" field. Interests come up in the onboarding chat, so here they are only in the learner's own
words (first wish, goal note) where they would come up. The judges see the whole profile, interests included.

## The five criteria (Hamid, 2026-12-08)
Each judge scores each plan 1 to 5 with a one-line reason. Judges see the whole plan (all deck titles, situations and
items) and the cards of the first 3 decks, never which arm it is.
1. **Lesson structure:** decks follow a clear path (easy to hard, basics first), each deck is one clear situation, no repeats, nothing important for the goal missing.
2. **Personalization:** fits the learner's goal, job, interests and first wish; the first deck is clearly about them; examples talk about their life.
3. **Level fit:** items are new and right for the level; the mix of words / collocations / phrases / idioms matches the table in `content-rules.ts`.
4. **Usefulness:** real daily-life language people say and read today; no rare, bookish or showy items.
5. **Correctness:** meanings, examples and translations are right and natural.

Each judge also says which plan it would give this learner (plan 1, plan 2 or tie). The two plans are shown as
"Plan 1" and "Plan 2". Which arm is Plan 1 is random per learner, and the two judges of one learner always see the
two plans in opposite orders, so neither arm is always first.
Also measured, not judged: **time to the first ready deck** and **AI cost per plan** (list prices).

## The decision rule (written before the results)
Hamid leans to templates because they give structure. So:
- **Keep templates** unless live is clearly better.
- **Live wins** only if its mean total (mean of the 5 criteria, both judges, all learners) is **at least 0.3 higher** on the 1–5 scale **AND** the judges prefer it in **at least 7 of 10** learners. A learner counts for live when both judges pick live, or one picks live and the other says tie.
- If templates win on structure but lose on personalization by **0.5 or more**, the answer is **"template + stronger tailoring"**, with what to change.
- Otherwise (a tie) = templates.

## The judges
The brief asked for **Claude Fable and one non-OpenAI judge**. That pair is **Fable + Gemini 4 Carbon** (Google), and it
is the pair the decision rule uses. Templates were written by Claude, live plans and all cards by OpenAI, so Gemini is
the one judge with no stake in either arm.

Two more judges were run as checks, blind in the same way, and are shown apart:
- **OpenAI `gpt-6.2-astra`.** On the morning of 2026-12-08 Gemini and xAI had no credit, so the first run used astra as the second judge. Its company wrote the live plans.
- **Claude Opus 5.5.** Its company wrote the templates, so if it is biased, it leans to templates.

## Results

### The short answer
**Live plans win clearly. Every judge gives live the higher total.** Live wins lesson structure, personalization,
level fit and usefulness; correctness is a tie.

| Criterion (1–5) | Template | Live | Live − template | Fable T / L | Gemini T / L | astra (check) T / L | Opus (check) T / L |
|---|---|---|---|---|---|---|---|
| Lesson structure | 2.55 | 3.95 | **+1.40** | 2.80 / 3.90 | 2.30 / 4.00 | 2.80 / 3.90 | 2.50 / 3.70 |
| Personalization | 2.20 | 4.40 | **+2.20** | 2.20 / 4.70 | 2.20 / 4.10 | 3.10 / 4.50 | 2.40 / 4.10 |
| Level fit | 2.45 | 3.85 | **+1.40** | 2.60 / 4.00 | 2.30 / 3.70 | 2.70 / 4.00 | 2.10 / 3.00 |
| Usefulness | 3.45 | 4.45 | **+1.00** | 3.40 / 4.20 | 3.50 / 4.70 | 3.70 / 4.60 | 3.10 / 3.80 |
| Correctness | 4.05 | 4.05 | 0.00 | 4.00 / 3.90 | 4.10 / 4.20 | 4.10 / 3.90 | 3.80 / 3.70 |
| **Total (mean of 5)** | **2.94** | **4.14** | **+1.20** | 3.00 / 4.14 | 2.88 / 4.14 | 3.28 / 4.18 | 2.78 / 3.66 |

The Template, Live and difference columns are the rule pair (Fable and Gemini). All four judges together: template
2.98, live 4.03 (+1.04); correctness 4.00 vs 3.92.

### Per learner
| Learner | Template | Live | Fable prefers | Gemini prefers | Together (rule) | astra (check) | Opus (check) |
|---|---|---|---|---|---|---|---|
| A0 travel | 2.80 | 4.40 | live | live | **live** | live | live |
| A1 shopping | 2.70 | 4.00 | live | live | **live** | template | live |
| A2 daily life | 3.10 | 4.20 | live | live | **live** | live | live |
| B1 nurse at work | 2.80 | 4.20 | live | live | **live** | live | live |
| B1 IELTS | 3.40 | 4.40 | live | live | **live** | live | live |
| B2 software engineer | 2.80 | 4.10 | live | live | **live** | live | live |
| B2 general | 2.70 | 3.80 | live | live | **live** | live | live |
| C1 lawyer | 2.50 | 4.50 | live | live | **live** | live | live |
| C1 general | 3.30 | 4.10 | live | live | **live** | live | live |
| C2 general | 3.30 | 3.70 | live | template | split | live | live |

Totals are the mean of Fable and Gemini. **Live is preferred in 9 of 10 learners, templates in 0, split in 1.**
Counting all four judges by majority, live wins all 10. Of the 40 blind picks, 38 are live. Position did not drive the
picks: each judge chose the plan shown first about half the time (Fable 6 of 10, Gemini 5, astra 5, Opus 4).

### Applying the decision rule
- Live's mean total is **1.20 higher** (bar: 0.3). ✅
- The judges prefer live in **9 of 10** learners (bar: 7). ✅
- So: **live wins.** The "template + stronger tailoring" branch does not apply: templates do not win on structure, they lose on it.

The rule holds with every pair of judges tried: Fable + astra gives +1.02 and 9 of 10; all four
together give +1.04 and 10 of 10.

### Why the judges picked live (their reasons, short)
- **Templates are generic after deck 1.** Tailoring adds one personal deck and changes the order; the other ~43 decks are the journey's general course. Every judge says this for nearly every learner ("Plan 1 abandons nursing after Deck 1 for generic office and commercial sales English", Gemini).
- **A template is often not the learner's course.** Only 9 templates exist. The nurse gets the general *work* template (office English: "Delegating and sharing tasks", "Giving a status update"). The lawyer gets the *everyday* C1 template, because there is no C1 work template.
- **Templates miss the level table** (they were made before the content rules): A0/A1 templates are almost all single words (19 of 20; the table says 14), and the C1/C2 template has about 5 idioms in 20 (the table says 2). Judges: "idiom-heavy", "wastes hundreds of items on A0 basics he already knows".
- **Live plans follow the learner's story** in order (the trip from check-in to the hotel; the ward from admission to discharge; a negotiation from limits to signing), so judges also scored them higher on structure.
- **Where templates are better:** fewer too-easy words and more items. Live plans repeat some items across decks, have a few sentence-like items, and the level check had to swap about 11 too-easy items per live plan (about 2 per template plan). The one split (C2): Gemini found the live plan's vocabulary too basic for C2 and some cards wrong, and preferred the template's idiomatic British English; the other three judges preferred live because it also covers his work and London life.

## Three short side-by-side examples
**B1 nurse (Elif), first 8 decks**
- Template: Pain and Medicine · Starting a new job · Checking you understood · Asking for help · Reporting a problem · Delegating and sharing tasks · Giving a status update · Making and taking calls
- Live: Pain, Medicine and Relief · Meeting Your Patient · Listening and Checking Understanding · Taking Medicines Safely · Describing Symptoms · Checking Vital Signs · Spotting Sudden Changes · Calling for Urgent Help

**C1 lawyer (Ayşe), first 8 decks**
- Template: Negotiating and Confirming Terms · Giving opinions and disagreeing · Dealing with paperwork · Texting and messaging · On the phone · Asking favours and saying no · Making and changing plans · Small talk with strangers
- Live: Negotiation Emails to Clients · Clarifying Client Priorities · Setting Negotiating Limits · Opening the Negotiation · Probing the Other Side · Framing a Proposal · Diplomatic Pushback · Trading Concessions

**A0 travel (Laleh), deck 6**
- Template "About me": I, you, my, name, be, your, from, live, country, age, speak, English, address, how old are you?
- Live "Airport Check-In": passport, suitcase, heavy, counter, kilo, scale, weigh, boarding pass, Here's my passport., Can I check this bag?, Is this my boarding pass?

## Time and cost (not judged)
| Per plan | Template | Live |
|---|---|---|
| Skeleton made (median) | 22 s | 68 s |
| **First deck ready (median)** | **40 s** | **87 s** |
| First deck ready (slowest) | 55 s | 107 s |
| **AI cost per plan** (skeleton + level check + cards of 3 decks) | **$0.38** | **$1.22** |
| Decks / items in the plan (mean) | 44 / about 1,110 | 40 / about 850 |

"First deck ready" here is the skeleton, the level check and the first deck's cards. The app also draws pictures and
writes quick checks before the deck is ready; that adds the same time to both arms. Two plans were made at a time.
**Live doubles the wait on "Making your plan" (about +45 s) and costs about $0.85 more per new learner.**

**Plan size:** live plans for A0 and A1 have about 470 items (40 decks of 10 to 15), about half of "your next 1,000
words". The A0 template has 550; the A1 template has 1,100 because its decks have about 26 items, more than the
10 to 15 the contract gives A1 (`checkSkeleton` only cuts decks at 30). From A2 up, live plans have 920 to 980 items.

What this eval cost: making the plans $16.00, the two plans remade after the OpenAI outage $2.39, all judge calls
(four judges) $13.02: **about $31** (list prices).

## Recommendation
By the rule Hamid set, **live wins: make plans for English learners live, like every other language.** The judges'
reasons say templates lose mainly because, after one personal deck, they are a general course that may not even be
the learner's field. A better template (made with the new content rules) would fix the item mix but not that.

Before switching, three things to decide or fix (each is its own small change, none is done here):
1. **The wait.** "Making your plan" goes from about 40 s to about 87 s (up to 107 s). The plan screen already shows the steps, but this is the biggest cost of the switch for the learner.
2. **Plan size at A0 and A1.** About 470 items, not 1,000. Either more decks for beginners, or the plan band should not say "1,000 words" for them.
3. **Too-easy words and repeats in live plans.** The level check swaps about 11 too-easy items per plan, and judges still name repeats across decks and a few sentence-like items. A duplicate and item-length check over the whole live plan would catch most of it.

If Hamid wants to keep the lesson-structure idea from templates, one middle road is to give the live writer the
template's deck list as a *guide* (not as the plan). That was not tested here.

## Caveats
- **The 9 templates were made before the content rules** (4 of 9 did not pass: three at 84–85, `en-c1-c2` at 75). Not remade here, as agreed. This hurts templates on level fit; it does not explain the personalization gap.
- **OpenAI's credit ran out in the middle of the first run.** Hamid added credit the same day. The two live plans that were written mostly or partly by the Claude backup (C1 general, C2) were made again. Right after the top-up OpenAI still answered a few calls with 429, so about 15% of those two plans (by cost) is still from the backup models (Sonnet 5.5 for words, Fable for the outline). That is what the app does in production when OpenAI fails. The first-run versions are kept as `*.live.outage.json`.
- **One plan per learner per arm**, 10 learners, LLM judges only (no human teacher). Live plans differ from run to run more than templates do.
- **The app has no "interests" field**, so interests reached the writer only inside the learner's own words. Judges saw the full profile.
- **Not made in either arm:** pictures, sounds, quick checks, the plan's sentence and translated titles. Timings were measured from this Mac, two plans at a time, not on the server.
- Prices are list prices, so cost is close, not exact.

## Run it again
```bash
cd apps/server
set -a; . ~/.config/ai-keys/keys.env; set +a        # never print the keys
npx tsx scripts/template-vs-live.ts make             # both plans for the 10 learners (about $16)
npx tsx scripts/template-vs-live.ts judge --judges fable,carbon      # the rule pair (about $5); astra, opus for the checks
npx tsx scripts/template-vs-live.ts report --judges fable,carbon
```
Everything is saved in `apps/server/tmp/template-vs-live/` (not in git), so a rerun goes on where it stopped and
`report` costs nothing. A plan whose file exists is not made again: delete `tmp/template-vs-live/plans/<learner>.<arm>.json`
to make it again.
