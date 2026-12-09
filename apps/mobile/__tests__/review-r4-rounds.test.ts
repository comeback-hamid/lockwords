import { bigCelebration, countRound, cutRound, endKind, streakMilestone, type Done } from '@/review/rounds';

// Round 4, part A (docs/v2/round-4.md): today's items are cut into rounds of 10 to 15; each round ends with the round
// card, which counts what this round did; some round cards are a big celebration.

describe('cutRound: how many items the next round takes', () => {
  test('15 items or fewer: one round', () => {
    for (const n of [1, 9, 10, 12, 15]) expect(cutRound(n)).toBe(n);
  });
  test('more: as few rounds as can be, of even size, so every round is 10 to 15', () => {
    expect(cutRound(20)).toBe(10); // 10 + 10
    expect(cutRound(24)).toBe(12); // 12 + 12
    expect(cutRound(30)).toBe(15); // 15 + 15
    expect(cutRound(31)).toBe(11); // 11 + 10 + 10
    expect(cutRound(40)).toBe(14); // 14 + 13 + 13
  });
  // Item 128 (Hamid, 2026-12-09: "every round has at least 10 cards"): it was two even rounds, a little short (8 + 8,
  // 10 + 9). Now no round is under 10, so these lists are one round, a little long.
  test('16 to 19 cannot be cut into rounds of 10 to 15: one round, a little long', () => {
    expect(cutRound(16)).toBe(16);
    expect(cutRound(19)).toBe(19);
  });
  test('every piece of a long list stays 10 to 15', () => {
    for (let n = 20; n <= 200; n++) {
      let left = n;
      while (left > 0) {
        const piece = cutRound(left);
        expect(piece).toBeGreaterThanOrEqual(10);
        expect(piece).toBeLessThanOrEqual(15);
        left -= piece;
      }
    }
  });
});

describe('countRound: what this round did, from the app’s own count', () => {
  const log: Done[] = [
    { key: 'c1', cardId: 'c1', kind: 'new' },
    { key: 'c2', cardId: 'c2', kind: 'review' },
    { key: 'check:k1', cardId: 'c1', kind: 'review', right: true }, // a check of a word new today: it is a new word
    { key: 'c1', cardId: 'c1', kind: 'review' }, // a first Hard came back: still one word
    { key: 'check:p3', cardId: 'c3', kind: 'practice', right: true },
    { key: 'check:p4', cardId: 'c4', kind: 'practice', right: false },
  ];
  test('words are counted once; practice as right of answered', () => {
    expect(countRound(log)).toEqual({ newWords: 1, reviewed: 1, practiceRight: 1, practiceTotal: 2 });
  });
  test('nothing done: zeros', () => {
    expect(countRound([])).toEqual({ newWords: 0, reviewed: 0, practiceRight: 0, practiceTotal: 0 });
  });
});

describe('endKind: what the round card offers', () => {
  test('more rounds wait on the phone: swipe on', () => {
    expect(endKind({ canContinue: false }, 5)).toBe('more');
  });
  test('the server has a next round (or does not say): swipe on', () => {
    expect(endKind({ canContinue: true }, 0)).toBe('more');
    expect(endKind({}, 0)).toBe('more');
  });
  test('nothing to go on with: words being made, or all done for today', () => {
    expect(endKind({ canContinue: false, wordsMaking: true }, 0)).toBe('soon');
    expect(endKind({ canContinue: false, wordsMaking: false }, 0)).toBe('allDone');
    expect(endKind({ canContinue: false }, 0)).toBe('allDone');
  });
});

describe('bigCelebration', () => {
  const base = { firstToday: false, learnedNow: 30, newThisRound: 3 };
  test('the first round of the day', () => {
    expect(bigCelebration({ ...base, firstToday: true })).toBe(true);
  });
  test('a streak of 3, 7, 14, 30, 60 or 100 days: shown big on the first round of that day', () => {
    for (const days of [3, 7, 14, 30, 60, 100]) expect(streakMilestone(days)).toBe(true);
    for (const days of [2, 4, 8, 99]) expect(streakMilestone(days)).toBe(false);
  });
  test('every 50 words learned: this round crossed 50, 100, …', () => {
    expect(bigCelebration({ ...base, learnedNow: 51, newThisRound: 3 })).toBe(true);
    expect(bigCelebration({ ...base, learnedNow: 100, newThisRound: 1 })).toBe(true);
    expect(bigCelebration({ ...base, learnedNow: 53, newThisRound: 2 })).toBe(false);
    expect(bigCelebration({ ...base, learnedNow: 49, newThisRound: 5 })).toBe(false);
  });
  test('any other round: the normal confetti', () => {
    expect(bigCelebration(base)).toBe(false);
  });
});
