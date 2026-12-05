# Level eval: the English templates

2026-12-05. Judge: claude-sonnet-5-5. Bar: average fit 4 of 5 or more; no single word of a B2+ plan among the 2,000 most common words unless the topic needs it.

| Plan | From | Decks judged | Fit | Decks under 4 | Too common words | Bar |
|---|---|---|---|---|---|---|
| en-a0-a1 | A0 | 42 | 4.29 | 0 | 0 | pass |
| en-a1-a2 | A1 | 41 | 3.78 | 9 | 0 | FAIL |
| en-a2-b1 | A2 | 44 | 3.77 | 10 | 0 | FAIL |
| en-b1-b2 | B1 | 44 | 3.98 | 1 | 0 | FAIL |
| en-b1-b2-ielts | B1 | 44 | 3.91 | 4 | 1: figure | FAIL |
| en-b1-b2-work | B1 | 44 | 3.98 | 1 | 0 | FAIL |
| en-b2-c1 | B2 | 44 | 4.00 | 0 | 0 | pass |
| en-b2-c1-work | B2 | 43 | 4.00 | 0 | 0 | pass |
| en-c1-c2 | C1 | 44 | 3.98 | 1 | 0 | FAIL |

Average fit: 3.96. Passed: 3 of 9.
Cost: 390 calls, 319,328 tokens in, 28,471 out, about $1.39.
