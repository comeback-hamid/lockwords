import { addToRound, advance, getRound, joinNext, nextFromRest, restOpens, setOpenInTab, setPhase, setRound, startRounds } from '@/review/round-store';
import { cutRound, ROUND_MAX, ROUND_MIN } from '@/review/rounds';
import type { RoundItem } from '@/review/types';

// Item 128 (Hamid, 2026-12-09): "every round has at least 10 cards" (docs/product.md 7.2). The app's part: its cut
// never makes a round under 10 from a list of 10 or more, and a few items that wait are never a round of their own
// while the server has a next round.
const card = (i: number) => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false });
const asCard = (i: number): RoundItem => ({ kind: 'card', card: card(i) });
const cards = (from: number, n: number) => Array.from({ length: n }, (_, i) => asCard(from + i));
const ids = (list: RoundItem[]) => list.map((i) => i.card.id);

beforeEach(() => {
  setOpenInTab(false);
  setRound([]);
});

describe('cutRound', () => {
  test('the number is 10', () => {
    expect(ROUND_MIN).toBe(10);
  });
  test('16 to 19 items are one round: two rounds would be under 10', () => {
    for (const n of [16, 17, 18, 19]) expect(cutRound(n)).toBe(n);
  });
  test('no list of 10 or more is ever cut into a round under 10; from 20 items every round is 10 to 15', () => {
    for (let n = 1; n <= 300; n++) {
      let left = n;
      while (left > 0) {
        const piece = cutRound(left);
        expect(piece).toBeGreaterThanOrEqual(Math.min(n, ROUND_MIN));
        if (n >= 2 * ROUND_MIN) expect(piece).toBeLessThanOrEqual(ROUND_MAX);
        left -= piece;
      }
    }
  });
});

describe('the items that wait (`rest`)', () => {
  test('a list of 16 is one round, nothing waits', () => {
    startRounds({ items: cards(1, 16), canContinue: true });
    expect(getRound().items).toHaveLength(16);
    expect(getRound().rest).toHaveLength(0);
  });
  test('a few words made meanwhile are not a round of their own while the server has a next round', () => {
    startRounds({ items: cards(1, 12), canContinue: true });
    addToRound([asCard(50), asCard(51)]);
    expect(restOpens()).toBe(false);
    expect(nextFromRest()).toBe(false);
    expect(ids(getRound().rest)).toEqual(['c50', 'c51']); // they still wait: the server's next round holds them
    expect(getRound().items).toHaveLength(12);
    // The server had nothing after all: they are the round.
    expect(nextFromRest(true)).toBe(true);
    expect(ids(getRound().items)).toEqual(['c50', 'c51']);
    expect(getRound().rest).toHaveLength(0);
  });
  test('the server has no next round (or an older server did not say): the few that wait open', () => {
    startRounds({ items: cards(1, 12), canContinue: false });
    addToRound([asCard(50)]);
    expect(restOpens()).toBe(true);
    expect(nextFromRest()).toBe(true);
    expect(ids(getRound().items)).toEqual(['c50']);
  });
  test('ten or more that wait are a round of their own', () => {
    startRounds({ items: cards(1, 12), canContinue: true });
    addToRound(cards(50, 10));
    expect(restOpens()).toBe(true);
    expect(nextFromRest()).toBe(true);
    expect(getRound().items).toHaveLength(10);
  });
  test('nothing waits: nothing opens, also when asked to open what there is', () => {
    startRounds({ items: cards(1, 12), canContinue: true });
    expect(restOpens()).toBe(false);
    expect(nextFromRest()).toBe(false);
    expect(nextFromRest(true)).toBe(false);
  });
});

describe('joinNext: the server’s next round joins a round that is open (a word tapped on the widget)', () => {
  const end = { counts: { newWords: 0, reviewed: 0, practiceRight: 0, practiceTotal: 0 }, kind: 'more' as const, streakDays: null, big: false, bigStreak: false, practiceLine: false, celebrated: true };
  test('the card on screen stays; the server’s items come after it; a round from "next"', () => {
    setRound([card(9), card(1), card(2)]);
    joinNext({ items: [asCard(2), asCard(1), ...cards(20, 8)], canContinue: true, newWordsDone: true });
    expect(ids(getRound().items)).toEqual(['c9', 'c2', 'c1', ...ids(cards(20, 8))]);
    expect(getRound()).toMatchObject({ index: 0, source: 'next', rest: [], info: { canContinue: true, newWordsDone: true } });
  });
  test('the learner went on meanwhile: what was done and the card on screen stay', () => {
    setRound([card(9), card(1), card(2)]);
    advance();
    joinNext({ items: [asCard(1), asCard(2), asCard(20)], canContinue: true });
    expect(ids(getRound().items)).toEqual(['c9', 'c1', 'c2', 'c20']);
    expect(getRound().index).toBe(1);
  });
  test('the round ended meanwhile, or the server gave nothing new: nothing changes', () => {
    setRound([card(9)]);
    advance();
    setPhase('end', end);
    joinNext({ items: cards(20, 3), canContinue: true });
    expect(ids(getRound().items)).toEqual(['c9']);
    expect(getRound().source).toBe('today');
    setRound([card(9)]);
    joinNext({ items: [asCard(9)], canContinue: true });
    expect(getRound().source).toBe('today');
  });
});
