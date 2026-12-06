import { readKept, reopen, resetKeeper, setKeeperClock, setShelf, startKeeping, type Kept, type Shelf } from '@/review/round-keeper';
import { addToRound, getRound, nextFromRest, record, setOpenInTab, setPhase, setRound, startRounds, swiped, undone, unrecord } from '@/review/round-store';
import type { Round, RoundItem } from '@/review/types';

// Round 4, A1 and A5: the round store cuts the server's list into rounds, counts what the learner did, and the keeper
// keeps the tab between rounds (the round card, Kai's message) as well as in the middle of a round.
const card = (i: number) => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false });
const asCard = (i: number): RoundItem => ({ kind: 'card', card: card(i) });
const cards = (from: number, n: number) => Array.from({ length: n }, (_, i) => asCard(from + i));
const ids = (list: RoundItem[]) => list.map((i) => (i.kind === 'card' ? i.card.id : `check:${i.check.id}`));
const roundOf = (items: RoundItem[]): Round => ({ items, canLearnMore: false, cards: [] });

let stored: string | null = null;
const shelf: Shelf = { read: async () => stored, write: async (t) => void (stored = t), remove: async () => void (stored = null) };

beforeEach(() => {
  resetKeeper();
  setShelf(shelf);
  setKeeperClock(() => new Date(2026, 11, 5, 12, 0));
  stored = null;
  setOpenInTab(false);
  setRound([]);
});

describe('rounds of 10 to 15', () => {
  test('a long list opens its first round; the rest waits for the next rounds', () => {
    startRounds({ items: cards(1, 31), canContinue: true, newWordsDone: false });
    expect(getRound().items).toHaveLength(11);
    expect(getRound().rest).toHaveLength(20);
    expect(getRound().info).toEqual({ canContinue: true, newWordsDone: false, wordsMaking: undefined });
    expect(nextFromRest()).toBe(true);
    expect(ids(getRound().items)).toEqual(ids(cards(12, 10)));
    expect(nextFromRest()).toBe(true); // the last 10: a round of its own
    expect(getRound().items).toHaveLength(10);
    expect(nextFromRest()).toBe(false);
  });
  test('15 or fewer: one round', () => {
    startRounds({ items: cards(1, 14) });
    expect(getRound().items).toHaveLength(14);
    expect(getRound().rest).toHaveLength(0);
  });
  test('words made meanwhile wait for the next rounds; the round on screen keeps its size', () => {
    startRounds({ items: cards(1, 12) });
    addToRound([asCard(3), asCard(50)]);
    expect(getRound().items).toHaveLength(12);
    expect(ids(getRound().rest)).toEqual(['c50']);
  });
});

describe('the log the round card counts', () => {
  test('Undo takes the last entry back; a swipe that could not be saved does not count', () => {
    startRounds({ items: cards(1, 3) });
    record({ key: 'c1', cardId: 'c1', kind: 'new' });
    swiped();
    record({ key: 'c2', cardId: 'c2', kind: 'review' });
    swiped();
    undone();
    expect(getRound().log.map((d) => d.key)).toEqual(['c1']);
    unrecord('c1');
    expect(getRound().log).toEqual([]);
  });
  test('a new round starts with an empty log', () => {
    startRounds({ items: cards(1, 20) });
    record({ key: 'c1', cardId: 'c1', kind: 'new' });
    nextFromRest();
    expect(getRound().log).toEqual([]);
  });
});

describe('kept between rounds (A5)', () => {
  test('left on the round card: kept with the card; over for the day: forgotten', async () => {
    startKeeping();
    startRounds({ items: cards(1, 2) });
    setOpenInTab(true);
    swiped();
    swiped();
    setPhase('end', { counts: { newWords: 2, reviewed: 0, practiceRight: 0, practiceTotal: 0 }, kind: 'more', streakDays: null, big: false, bigStreak: false, practiceLine: false, celebrated: true });
    const kept = await readKept();
    expect(kept).toMatchObject({ phase: 'end', index: 2, end: { counts: { newWords: 2 }, celebrated: true } });
    setPhase('kai');
    expect((await readKept())?.phase).toBe('kai');
    setOpenInTab(false); // no round any more today
    expect(await readKept()).toBeNull();
  });
});

describe('reopen with rounds that wait', () => {
  const kept = (items: RoundItem[], index: number, rest: RoundItem[]): Kept => ({ day: '2026-12-05', source: 'today', items, index, rest });
  test('the round goes on where it was; words made meanwhile wait after the rounds that wait', () => {
    const open = reopen(kept(cards(1, 4), 2, cards(10, 2)), roundOf([asCard(3), asCard(4), asCard(10), asCard(11), asCard(99)]));
    expect(open).toMatchObject({ index: 2 });
    expect(ids(open!.items)).toEqual(['c1', 'c2', 'c3', 'c4']);
    expect(ids(open!.rest)).toEqual(['c10', 'c11', 'c99']);
  });
  test('the round on screen is done elsewhere: the rounds that wait open', () => {
    const open = reopen(kept(cards(1, 2), 1, cards(10, 2)), roundOf([asCard(10), asCard(11)]));
    expect(open).toMatchObject({ index: 0, rest: [] });
    expect(ids(open!.items)).toEqual(['c10', 'c11']);
  });
});
