import { expect, test } from 'vitest';

import { decide, flow2Lines, MAX_SHOWS, type NoticeRow, type Swipe } from '../../src/kai/notice.js';
import { ENGLISH_SCRIPT } from '../../src/kai/script.js';

// Round 4 (docs/v2/round-4.md B2): Kai's message flow 2. The pure parts.
const T0 = new Date('2026-12-05T10:00:00Z');
const at = (i: number) => new Date(T0.getTime() + i * 1000);
const swipes = (tooEasy: number, hard: number, total = 20): Swipe[] => Array.from({ length: total }, (_, i) => ({ kind: i < tooEasy ? 'too_easy' : i < tooEasy + hard ? 'hard' : 'got_it', at: at(i + 1) }));
const row = (over: Partial<NoticeRow>): NoticeRow => ({ id: 'n1', userId: 'u1', kind: 'easy', step: 1, state: 'watching', countFrom: T0, quietUntil: null, planChangeId: null, ...over });

test('flow 2: after the watch the same sign asks first (no change yet); flow 1 still changes at once; a gone sign forgets', () => {
  expect(decide(row({ flow: 2 }), swipes(8, 0), T0)).toEqual({ do: 'askChange', kind: 'easy' });
  expect(decide(row({ flow: 2, kind: 'hard' }), swipes(0, 10), T0)).toEqual({ do: 'askChange', kind: 'hard' });
  expect(decide(row({ flow: 1 }), swipes(8, 0), T0)).toEqual({ do: 'change', kind: 'easy' });
  expect(decide(row({}), swipes(8, 0), T0)).toEqual({ do: 'change', kind: 'easy' }); // no flow = flow 1
  expect(decide(row({ flow: 2 }), swipes(2, 0), T0)).toEqual({ do: 'forget', countFrom: at(20) });
  expect(decide(row({ flow: 2 }), swipes(8, 0, 19), T0)).toEqual({ do: 'nothing' });
  // While the question waits, nothing new starts.
  expect(decide(row({ flow: 2, step: 2, state: 'open' }), swipes(20, 0), T0)).toEqual({ do: 'nothing' });
});

test("flow 2 lines: step 1 tells with one OK; step 2 asks with yes and no; a failed change says so", () => {
  const tell = flow2Lines('easy', 'tell', ENGLISH_SCRIPT, ENGLISH_SCRIPT);
  expect(tell.lines.map((l) => l.text)).toEqual([ENGLISH_SCRIPT.noticeEasyTell]);
  expect(tell.options).toEqual([{ key: 'ok', text: 'OK 👍' }]);
  const ask = flow2Lines('hard', 'ask', ENGLISH_SCRIPT, ENGLISH_SCRIPT);
  expect(ask.lines[0]!.text).toContain('**easier**');
  expect(ask.options!.map((o) => o.key)).toEqual(['yes', 'no']);
  expect(flow2Lines('easy', 'failed', ENGLISH_SCRIPT, ENGLISH_SCRIPT)).toEqual({ lines: [{ text: ENGLISH_SCRIPT.noticeChangeFailed }] });
  expect(MAX_SHOWS).toBe(3);
});
