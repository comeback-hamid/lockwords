# V2 code review (2026-12-02)

What was merged into `v2` today (PRs #94 to #108), read for real bugs: safety, cost, data loss, crashes. Not style.
Each finding: how bad, and fixed or not. Tests are in `apps/server/test/integration/v2-safety.test.ts` unless named.

How bad: **serious** = data of another learner, money without limit, lost or broken learner data, a stuck screen. **medium** = wrong numbers or a rare broken state. **minor** = needs a misbehaving client or a rare clock.

## 1. One learner reaching another learner's data
Checked every new route: `/v1/plan*`, `/v1/decks/{id}` (and `/generate`, `DELETE`), `/v1/cards/{id}` (back, swipe, delete), `/v1/checks/{id}/answer`, `/v1/review/*` (round with `deckId` and `first`, undo, more, home), `/v1/memory`, `/v1/profile*`, `/v1/widget-card/close`, `/v1/kai/plan-changes/{id}`, the `plan_changed` event, `/voices/{id}`.
- **No leak found.** Every store query filters by the caller (`kept(userId)`, `live(userId)`, `eq(userId)`); the plan order must name exactly the caller's own decks.
- Test: "a second learner reaches none of the first learner's …" (404 or nothing on every route; B's undo takes back nothing of A's; A's data is unchanged).
- `/voices/{id}` and `/pictures/{id}` have no login on purpose (random ids; a word sound is shared by all learners).

## 2. Money and load
| # | Finding | How bad | State |
|---|---|---|---|
| C1 | **Too easy → Undo → Too easy loop made a new spare card each time**, each with a content call, two checks, a picture and a sound. Undo removed the spare; the next Too easy made a fresh one. | serious | Fixed: the undone spare card comes back with its content (`takeSpare`). |
| C2 | **A deck whose preparation fails was tried again on every look at the plan.** `GET /v1/plan`, every swipe, round and Review home call `keepPrepared`; a failed try puts the deck back to skeleton, so a model that keeps failing was called again on every request (2 calls each). | serious | Fixed: a failed deck waits 10 minutes (`decks.prepare_started_at`, `claim`). |
| C3 | **A spare word whose card fails was queued again on every round read,** and two rounds read at once queued it twice. | serious | Fixed: tried again at most every 30 minutes, by one caller (`cards.prepare_tried_at`, `staleSpares`). |
| C4 | **No daily cap on Kai plan changes.** One at a time, but up to 200 chat turns a day; each change is a strong call plus about 8 fast calls, and it can make ready decks be prepared again. | serious | Fixed: at most 10 in 24 hours; Kai is told and says "tomorrow". |
| C5 | **The V1 route `POST /v1/decks/{id}/generate` filled a plan deck.** A plan deck keeps `status = 'proposed'`, so this route ran the V1 deck maker on it: a second set of cards and a skeleton marked ready, with empty cards in the round. Any client could do it. | serious | Fixed: the queue and `saveCards` refuse a deck with `plan_state`; the route answers 502 and nothing changes. |
| C6 | `keepPrepared` reads all of a learner's decks and cards on every swipe, round, home and plan read. | medium (load) | Not changed: cheap with the new indexes; revisit if the server gets slow. |
| C7 | A plan can be made again after a failed try with no cap. | minor | Decided: no cap. A plan fails only when the models fail; a learner cannot make it fail. |

Reorder, remove a deck and "Learn 5 more" prepare at most the plan's own decks, each once: bounded by the plan size.

## 3. Jobs
| # | Finding | How bad | State |
|---|---|---|---|
| J1 | **A deck could stay "preparing" for ever** when its job died (server stopped after pg-boss gave up, or the job expired). Nothing took it again, and Kai could not change it. | serious | Fixed: a deck "preparing" for 15 minutes is taken again (`beingPrepared`, `claim`). |
| J2 | A failed picture or sound never blocks a deck: `drawDeckPictures` never throws; sounds are started and never waited for. | — | Checked, fine. |
| J3 | Background failures are swallowed with no log line (`make.ts`, `prepare.ts`, `spare.ts`, `plan-change.ts`). Failures on the live server are invisible. | minor | Fixed: one `console.error` line per failed job (`src/log.ts`): what failed, the id, the error message cut to 300 characters. Never a prompt or profile text. |

## 4. Rules (review)
Checked and fine: stages and dates per swipe, the V1 names `easy` and `known`, the 04:00 day in the `X-Time-Zone` zone (bad or missing = UTC), new words per day across days and decks, Too easy (not counted, spare in, none left), quick checks (1 in 5, only after Got it, type by stage), a V1 learner's decks and cards under V2.
| # | Finding | How bad | State |
|---|---|---|---|
| R1 | Two swipes on one card at the same moment (app retry, double tap) are both saved: two history rows, one stage step. Undo then takes back one. Two new cards can also pass when one new word is left. | serious | Fixed: the check and the save run under one lock per learner; the second send gets 409. |
| R2 | Undo can run twice at once; a Too easy spare goes back into `spares` twice. | medium | Fixed: undo takes the same lock. |
| R3 | Undo after a check answer that saved no history row (first round, or word not due) takes back the swipe before it. | medium | Fixed: `review_days` keeps the day's newest answer and its time (migration 0022); when it is newer than the newest row, Undo takes back only that answer. |
| R4 | Undo leaves `lastReviewedAt`: a deck swiped once by mistake and undone counts as started for good (cannot move). | medium | Fixed: the history row keeps the card's old `lastReviewedAt`; undo puts it back. Also: undo of a removed card changes nothing (it used to change the card, then answer 409). |
| R5 | `learnedWords` counts removed cards and misses words moved by Use it. | medium | Fixed: counted from the cards (stage above 0, not Too easy, not removed). |
| R6 | The swipe route takes a new card that is not in today's round (a spare with no content yet, a later deck). | minor | Open. |
| R7 | On the night clocks go back, a Hard word can come back the same day. | minor | Open. |

## 5. Input and output
Checked and fine: Zod limits on every new body (words per day 5/10/15, ids are uuids, order max 200, answers 300 chars, Kai text 500); model output is cut and checked before it is saved (card content, checks, skeleton, plan changes); no model output reaches SQL, code or markup; no new log line prints a token, an email or profile text.
| # | Finding | How bad | State |
|---|---|---|---|
| I1 | One model item over 60 characters fails a whole skeleton or plan change (the array is parsed whole). For a language with no template, two such answers fail the plan. | medium | Fixed: model answers use `ModelDeckSchema` (a bad item is left out, a too-long side text is dropped); template files stay strict. |
| I2 | Quick-check options have no length cap; a non-string value fails the whole deck's preparation. | minor | Fixed: anything that is not text is empty; an option over 120 characters is left out. |
| I3 | No size cap on a word sound before it is saved. | minor | Fixed: a sound over 512 KB is not kept. |

## 6. Migrations
0016 to 0019: add-only, nullable or constant defaults, keys and indexes only on new empty tables. Safe on the live database.
| # | Finding | How bad | State |
|---|---|---|---|
| M1 | No index on `decks.user_id`, `cards.deck_id`, `review_events.card_id`, `cards.replaces_card_id`. The round reads the last swipe of each due card by `card_id`. | medium (serious as data grows) | Fixed: migration 0020 adds them (and the two new columns). |
| M2 | All pending migrations run in one transaction; a long V1 transaction makes them wait while holding locks. | minor | Open: deploy when the server is quiet. |

## 7. The app
| # | Finding | How bad | State |
|---|---|---|---|
| A1 | A swipe saved after the app's 10-second timeout is sent again; the server answers 409 for ever and the round never ends (no Close in the first round). | serious | Fixed: a 409 or 404 answer is final and counts as saved; only network errors and 5xx are tried again. |
| A2 | Undo after a quick check takes back the wrong thing (see R3). | serious | Fixed on the server (R3). |
| A3 | Double tap on GOT IT answers the next card too. | medium | Fixed: a button answers only the card it was drawn with. |
| A4 | Double tap on "Learn 5 more" adds 10. | medium | Fixed in the app (one request at a time). The server still adds 5 per request. |
| A5 | The Decks tab polls the plan status with no time limit. | medium | Fixed: the same 4-minute limit as onboarding, then Try again. |
| A6 | Onboarding answers live only in memory; the app killed before Practice starts onboarding again, and a new level keeps the old plan. | medium | Fixed: onboarding counts as finished as soon as the plan is ready (not at Practice). A restart opens the tabs; Start on Review home opens the very first round with its tutorial (it did not at first: found by the E2E session, fixed in the next PR with `askTutorial`). Decided: the answers before the plan stay in memory, as `src/onboarding/store.ts` says; a restart before the plan is asked for starts again, and that is safe. An app closed while the plan is being made: at start, a learner who has not finished onboarding but has a plan on the server goes back to the Kai screen at "Making your plan" (`src/onboarding/resume.ts`), then the plan box, or Try again if it failed. Nothing is saved again; the answers are on the server with the profile. |
| A7 | Double tap on a Kai onboarding option sends two answers. | medium | Fixed: one question at a time; Try again makes one plan. |
| A8 | Two quick reorders can overwrite each other. | minor | Open. |
| A9 | Undo has no in-flight guard. | minor | Fixed. |
Checked and fine: a skeleton deck opens no card, no picture or sound falls back, `GET /v1/plan` 404 shows "make a plan", the onboarding and Kai plan-change waits have time limits.

## Open serious findings
None after PR 2. Open medium ones: A6 (onboarding answers only in memory), I1 (one long model item fails a skeleton), J3 (no log line for background failures).

## Could not check
- The real models and the real pg-boss queue under load (tests use stand-ins and the inline runner; the queue paths were read, not run).
- The app on a device (no simulator in this session).
- Two Jest tests in `__tests__/review-v2-round.test.tsx` ("a right answer …", "Undo takes back a quick-check answer …") fail in a full run under load and pass alone, on the old code too: a 50 ms timer. Fixed by #111 (all 737 app tests pass after the merge). Other tests the lead saw fail at random on the busy Mac (2026-12-02): `test/unit/kai-script.test.ts` (two calls at once make one AI call), `kai-plan-change.test.ts` (waits 5 s for background work), `review-v2.test.ts` (a deck still `preparing`). The new `v2-safety.test.ts` waits up to 15 s for background work for the same reason.
