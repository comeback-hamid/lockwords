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
The brief asked for Claude Fable and one non-OpenAI judge. On 2026-12-08 **both other companies' accounts had no
credit** (Gemini: "prepayment credits are depleted"; xAI: "used all available credits"). So the second judge is
**OpenAI `gpt-6.2-astra`**. This pair is balanced on purpose: the templates were written by Claude, the live plans by
OpenAI. If a judge likes its own company's writing, Fable leans to templates and astra leans to live. Both judges are
shown apart below. (The cards in both arms are written by astra.)

A third judge was added after the run as a check: **Claude Opus 5.5**, blind in the same way. It is from the company
that wrote the templates, so if it is biased, it leans to templates. It is **not** part of the decision rule (the rule
was written for two judges); it is shown as a check.

## Results

### The short answer
**Live plans win clearly, on 4 of the 5 criteria, with all three judges.** Templates win only on correctness, by a little.

| Criterion (1–5) | Template | Live | Live − template | Fable T / L | astra T / L | Opus (check) T / L |
|---|---|---|---|---|---|---|
| Lesson structure | 2.74 | 3.84 | **+1.11** | 2.70 / 3.80 | 2.78 / 3.89 | 2.50 / 3.60 |
| Personalization | 2.68 | 4.53 | **+1.84** | 2.20 / 4.60 | 3.22 / 4.44 | 2.40 / 4.10 |
| Level fit | 2.58 | 3.84 | **+1.26** | 2.50 / 3.90 | 2.67 / 3.78 | 2.20 / 2.90 |
| Usefulness | 3.53 | 4.37 | **+0.84** | 3.30 / 4.20 | 3.78 / 4.56 | 3.10 / 3.70 |
| Correctness | 4.05 | 3.79 | −0.26 | 4.00 / 3.80 | 4.11 / 3.78 | 3.80 / 3.70 |
| **Total (mean of 5)** | **3.12** | **4.07** | **+0.96** | 2.94 / 4.06 | 3.31 / 4.09 | 2.80 / 3.60 |

The first four columns are the two rule judges (Fable and astra). Every judge gives live the higher total, including
Fable and Opus, whose company wrote the templates.

### Per learner
| Learner | Template | Live | Fable prefers | astra prefers | Together (rule) | Opus (check) |
|---|---|---|---|---|---|---|
| A0 travel | 3.10 | 4.10 | live | live | **live** | live |
| A1 shopping | 3.30 | 4.10 | live | template | split | live |
| A2 daily life | 3.30 | 4.20 | live | live | **live** | live |
| B1 nurse at work | 2.80 | 4.40 | live | live | **live** | live |
| B1 IELTS | 3.50 | 4.10 | live | live | **live** | live |
| B2 software engineer | 3.00 | 4.20 | live | – (no credit) | **live** | live |
| B2 general | 3.20 | 4.00 | live | live | **live** | live |
| C1 lawyer | 2.60 | 4.20 | live | live | **live** | live |
| C1 general | 2.90 | 4.10 | live | live | **live** | live |
| C2 general | 3.40 | 3.40 | live | template | split | template |

Totals are the mean of Fable and astra. **Live is preferred in 8 of 10 learners, templates in 0, split in 2.**
With Opus as well: live 9, template 1. Position did not drive the picks: each judge chose the plan shown first about
half the time (Fable 6 of 10, astra 6 of 9, Opus 5 of 10).

### Applying the decision rule
- Live's mean total is **0.96 higher** (bar: 0.3). ✅
- The judges prefer live in **8 of 10** learners (bar: 7). ✅
- So: **live wins.** The "template + stronger tailoring" branch does not apply (templates do not win on structure; they lose on it).

How safe is the 8 of 10? Two learners have a weak spot (see "Caveats": astra could not judge B2 software engineer, and
part of the C1 general live plan was written by the backup model). If both were counted against live, it would be 6 of
10. Opus, judging all 10, says 9 of 10. On the 8 learners with no weak spot at all, live leads by 1.05 (3.11 vs 4.16).

### Why the judges picked live (their reasons, short)
- **Templates are generic after deck 1.** Tailoring adds one personal deck and changes the order; the other ~43 decks are the journey's general course. All three judges say this for nearly every learner ("one relevant deck followed by a generic everyday-English list").
- **A template is often not the learner's course.** Only 9 templates exist. The nurse gets the general *work* template (office English: "Delegating and sharing tasks", "Giving a status update"). The lawyer gets the *everyday* C1 template, because there is no C1 work template.
- **Templates miss the level table** (they were made before the content rules): A0/A1 templates are almost all single words (19 of 20; the table says 14), and the C1/C2 template has about 5 idioms in 20 (the table says 2). Judges: "idiom-heavy", "full of items a B2 pharmacist already knows".
- **Live plans follow the learner's story** in order (the trip from check-in to the hotel; the ward from admission to discharge; a negotiation from limits to signing), so judges also scored them higher on structure.
- **Where templates are better:** cleaner cards (correctness 4.05 vs 3.79), fewer too-easy words, more items. Live plans repeat some items across decks, have a few sentence-like items, and the level check had to swap about 12 too-easy items per live plan (about 2 per template plan).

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

The one learner where templates did better (C2, Darius): two judges liked the template's cards and its new C1–C2 items;
the live plan had more repeats and basic words. But that live plan was mostly written by the backup model (see Caveats).

## Time and cost (not judged)
| Per plan | Template | Live |
|---|---|---|
| Skeleton made (median) | 22 s | 68 s |
| **First deck ready (median)** | **40 s** | **84 s** |
| First deck ready (slowest) | 55 s | 100 s |
| **AI cost per plan** (skeleton + level check + cards of 3 decks) | **$0.38** | **$1.21** |
| Decks / items in the plan (mean) | 44 / about 1,110 | 40 / about 850 |

"First deck ready" here is the skeleton, the level check and the first deck's cards. The app also draws pictures and
writes quick checks before the deck is ready; that adds the same time to both arms. Two plans were made at a time.
**Live doubles the wait on "Making your plan" (about +45 s) and costs about $0.80 more per new learner.**

**Plan size:** live plans for A0 and A1 have about 470 items (40 decks of 10 to 15), about half of "your next 1,000
words". The A0 template has 550; the A1 template has 1,100 because its decks have about 26 items, more than the
10 to 15 the contract gives A1 (`checkSkeleton` does not cut them). From A2 up, live plans have 920 to 960 items.

What this eval cost: making the plans $15.91, the two rule judges $6.34, the Opus check $2.36: **about $25** (list prices).

## Recommendation
By the rule Hamid set, **live wins: make plans for English learners live, like every other language.** The judges'
reasons say templates lose mainly because, after one personal deck, they are a general course that may not even be
the learner's field. A better template (made with the new content rules) would fix the level mix but not that.

Before switching, three things to decide or fix (each is its own small change, none is done here):
1. **The wait.** "Making your plan" goes from about 40 s to about 85 s (up to 100 s). The plan screen already shows the steps, but this is the biggest cost of the switch for the learner.
2. **Plan size at A0 and A1.** About 470 items, not 1,000. Either more decks for beginners, or the plan band should not say "1,000 words" for them.
3. **Card quality on live plans.** Correctness is 0.26 lower and the level check swaps about 12 too-easy items per plan. The judges mostly name repeats across decks and a few sentence-like items: a duplicate and item-length check over the whole live plan would catch most of it.

If Hamid wants to keep the lesson-structure idea from templates, one middle road is to give the live writer the
template's deck list as a *guide* (not as the plan). That was not tested here.

## Caveats
- **The 9 templates were made before the content rules** (4 of 9 did not pass: three at 84–85, `en-c1-c2` at 75). Not remade here, as agreed. This hurts templates on level fit; it does not explain the personalization gap.
- **The judges.** The brief asked for Claude Fable and a judge from a third company. Gemini and xAI had no credit, so the second judge is OpenAI astra. Templates are Claude-written, live plans and all cards OpenAI-written. Fable (Claude) still preferred live 10 of 10 and the Opus check 9 of 10, so a home bias toward templates did not decide it.
- **OpenAI's credit ran out during the run** (`credit_balance_exhausted`). Because of that: the C2 live plan was mostly written by the Claude backup models (Sonnet 5.5 and Fable), the C1 general live plan partly (4 calls), and astra could not judge B2 software engineer. These are exactly what the app does when OpenAI fails, but they are not a clean astra-vs-astra comparison. C2 is also the one learner Opus and astra gave to templates.
- **The same OpenAI account is the server's.** The key in `~/.config/lockwords/secrets.env` is the same as the one used here, so the live server has no OpenAI credit right now: plans and cards fall back to Claude, and pictures and word sounds (OpenAI only) fail until credit is added.
- **One plan per learner per arm**, 10 learners, LLM judges only (no human teacher). Live plans differ from run to run more than templates do.
- **The app has no "interests" field**, so interests reached the writer only inside the learner's own words. Judges saw the full profile.
- **Not made in either arm:** pictures, sounds, quick checks, the plan's sentence and translated titles. Timings were measured from this Mac, two plans at a time, not on the server.
- Prices are list prices, so cost is close, not exact.

## Run it again
```bash
cd apps/server
set -a; . ~/.config/ai-keys/keys.env; set +a        # never print the keys
npx tsx scripts/template-vs-live.ts make             # both plans for the 10 learners (about $16)
npx tsx scripts/template-vs-live.ts judge            # Fable + astra (about $6); --judges opus or fable,carbon for others
npx tsx scripts/template-vs-live.ts report --judges fable,astra
```
Everything is saved in `apps/server/tmp/template-vs-live/` (not in git), so a rerun goes on where it stopped and
`report` costs nothing. A plan whose file exists is not made again: delete `tmp/template-vs-live/plans/<learner>.live.json`
to remake the two plans the OpenAI credit gap touched (`c1-general`, `c2-general`) once there is credit.
