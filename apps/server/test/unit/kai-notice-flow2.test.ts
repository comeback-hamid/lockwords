import { expect, test } from 'vitest';

import { decide, flow2Lines, MAX_SHOWS, type NoticeRow, type Swipe } from '../../src/kai/notice.js';
import { ENGLISH_SCRIPT } from '../../src/kai/script.js';

// Round 4 (docs/v2/round-4.md B2): Kai's message flow 2. The pure parts.
const T0 = new Date('2026-12-05T10:00:00Z');
const at = (i: number) => new Date(T0.getTime() + i * 1000);
const swipes = (tooEasy: number, hard: number, total = 20): Swipe[] => Array.from({ length: total }, (_, i) => ({ kind: i < tooEasy ? 'too_easy' : i < tooEasy + hard ? 'hard' : 'got_it', at: at(i + 1) }));
const row = (over: Partial<NoticeRow>): NoticeRow => ({ id: 'n1', userId: 'u1', kind: 'easy', step: 1, state: 'watching', countFrom: T0, quietUntil: null, planChangeId: null, ...over });

// Batch 0 (Hamid, 2026-12-08): the window is 10, and the plan never changes: no step 2 question is asked any more.
test('flow 2: after the watch the same sign ends the watch (no plan change); a gone sign forgets', () => {
  const ten = (e: number, h: number, total = 10) => swipes(e, h, total);
  expect(decide(row({ flow: 2 }), ten(4, 0), T0)).toEqual({ do: 'done', countFrom: at(10) });
  expect(decide(row({ flow: 2, kind: 'hard' }), ten(0, 5), T0)).toEqual({ do: 'done', countFrom: at(10) });
  expect(decide(row({ flow: 1 }), ten(4, 0), T0)).toEqual({ do: 'done', countFrom: at(10) });
  expect(decide(row({ flow: 2 }), ten(1, 0), T0)).toEqual({ do: 'forget', countFrom: at(10) });
  expect(decide(row({ flow: 2 }), ten(4, 0, 9), T0)).toEqual({ do: 'nothing' });
  // While the question waits, nothing new starts.
  expect(decide(row({ flow: 2, step: 2, state: 'open' }), ten(10, 0), T0)).toEqual({ do: 'nothing' });
});

// Batch 0: step 1 speaks about the next 10 cards (too easy tells with a casual button, too hard asks). The old step 2
// question and the failed line stay for rows made before.
test("flow 2 lines: too easy tells with one casual button; too hard asks; step 2 asks with yes and no; a failed change says so", () => {
  const tell = flow2Lines('easy', 'tell', ENGLISH_SCRIPT, ENGLISH_SCRIPT);
  expect(tell.lines.map((l) => l.text)).toEqual([ENGLISH_SCRIPT.noticeEasyCheck]); // b20-level-fit: Kai checks the next decks (was noticeEasyNext, the next 10 cards)
  expect(tell.options).toEqual([{ key: 'ok', text: 'Cool, I’ll keep swiping 👍' }]);
  expect(flow2Lines('hard', 'tell', ENGLISH_SCRIPT, ENGLISH_SCRIPT).options!.map((o) => o.key)).toEqual(['yes', 'no']);
  const ask = flow2Lines('hard', 'ask', ENGLISH_SCRIPT, ENGLISH_SCRIPT);
  expect(ask.lines[0]!.text).toContain('**easier**');
  expect(ask.options!.map((o) => o.key)).toEqual(['yes', 'no']);
  expect(flow2Lines('easy', 'failed', ENGLISH_SCRIPT, ENGLISH_SCRIPT)).toEqual({ lines: [{ text: ENGLISH_SCRIPT.noticeChangeFailed }] });
  expect(MAX_SHOWS).toBe(3);
});

