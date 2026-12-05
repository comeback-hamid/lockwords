# Level eval: the English templates

2026-12-05. Judge: claude-sonnet-5-5. Bar: average fit 4 of 5 or more; no single word of a B2+ plan among the 2,000 most common words unless the topic needs it.

| Plan | From | Decks judged | Fit | Decks under 4 | Too common words | Bar |
|---|---|---|---|---|---|---|
| en-a0-a1 | A0 | 42 | 4.14 | 2 | 0 | pass |
| en-a1-a2 | A1 | 41 | 3.63 | 13 | 0 | FAIL |
| en-a2-b1 | A2 | 44 | 3.89 | 5 | 4: believe, actually, pleased, lovely | FAIL |
| en-b1-b2 | B1 | 44 | 3.98 | 1 | 12: lately, appreciate, willing, personally, frankly, owe | FAIL |
| en-b1-b2-ielts | B1 | 44 | 3.80 | 9 | 9: frankly, lively, besides, absolutely, partly, entirely | FAIL |
| en-b1-b2-work | B1 | 44 | 3.77 | 10 | 9: forward, stuck, appreciate, duty, fault, upset | FAIL |
| en-b2-c1 | B2 | 44 | 4.00 | 0 | 3: broke, packed, ghost | FAIL |
| en-b2-c1-work | B2 | 43 | 3.91 | 4 | 0 | FAIL |
| en-c1-c2 | C1 | 44 | 3.93 | 3 | 2: ghost, dated | FAIL |

Average fit: 3.89. Passed: 1 of 9.
Cost: 390 calls, 291,643 tokens in, 28,791 out, about $1.31.
