# Level eval: the English templates after the fix

2026-12-05. Judge: claude-sonnet-5-5. Bar: average fit 4 of 5 or more; no single word of a B2+ plan among the 2,000 most common words unless the topic needs it.

| Plan | From | Decks judged | Fit | Decks under 4 | Too common words | Bar |
|---|---|---|---|---|---|---|
| en-a1-a2 | A1 | 41 | 3.78 | 9 | 0 | FAIL |
| en-a2-b1 | A2 | 44 | 3.75 | 11 | 2: actually, missing | FAIL |
| en-b1-b2 | B1 | 44 | 4.00 | 0 | 2: appreciate, willing | FAIL |
| en-b1-b2-ielts | B1 | 44 | 3.91 | 4 | 2: frankly, namely | FAIL |
| en-b1-b2-work | B1 | 44 | 3.98 | 1 | 5: duty, fault, upset, kindly, blame | FAIL |
| en-b2-c1 | B2 | 44 | 4.00 | 0 | 0 | pass |
| en-b2-c1-work | B2 | 43 | 4.00 | 0 | 0 | pass |
| en-c1-c2 | C1 | 44 | 3.98 | 1 | 2: ghost, dated | FAIL |

Average fit: 3.92. Passed: 2 of 8.
Cost: 743 calls, 624,370 tokens in, 62,897 out, about $3.28.

- en-a1-a2: 10 decks made again, 21 items swapped.
- en-a2-b1: 12 decks made again, 40 items swapped.
- en-b1-b2: 2 decks made again, 4 items swapped.
- en-b1-b2-ielts: 8 decks made again, 13 items swapped.
- en-b1-b2-work: 9 decks made again, 11 items swapped.
- en-b2-c1: 1 decks made again, 7 items swapped.
- en-b2-c1-work: 1 decks made again, 1 items swapped.
- en-c1-c2: 4 decks made again, 5 items swapped.
