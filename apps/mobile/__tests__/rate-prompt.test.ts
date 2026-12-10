import * as StoreReview from 'expo-store-review';

import type { ReviewCard } from '@/api/client';
import { SECURE_KEYS } from '@/auth/session-storage';
import * as KeyStore from '@/platform/key-store';
import { ASK_WAIT_MS, maybeAskForReview, watchRounds } from '@/rate/ask';
import { asked, mayAsk, newState, roundDone, wentWell, type RateState } from '@/rate/rule';
import { RATE_KEY, readRateState } from '@/rate/state';
import { cameBack, record, setPhase, setRound, swiped, type RoundEnd } from '@/review/round-store';
import type { Done } from '@/review/rounds';
import { noteFailedSave, resetSaves } from '@/review/saver';
import type { RoundItem } from '@/review/types';

// Item 120 (Hamid, 2026-12-09): the app asks for a rating with the phone's own prompt, at a good moment.
// The rule is in docs/product.md 7.2 ("Rate the app") and openspec/changes/b18-rate-prompt.

jest.mock('expo-secure-store', () => {
  const kept = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => kept.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void kept.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void kept.delete(k)),
  };
});
let mockNow = new Date(2026, 11, 20, 10, 0);
jest.mock('@/review/dev-clock', () => ({ appNow: () => mockNow }));

const review = StoreReview as jest.Mocked<typeof StoreReview>;
const DAY = 86_400_000;
const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h, 0);
const state = (over: Partial<RateState> = {}): RateState => ({ firstDay: '2026-12-01', days: 3, lastDay: '2026-12-20', asked: [], version: null, ...over });

describe('mayAsk: the rule', () => {
  const now = at(2026, 12, 20);

  it('says yes on the third review day with a round, after the install day', () => {
    expect(mayAsk(state(), now, '1.0.0')).toBe(true);
  });

  it('says no before rounds were finished on 3 different review days', () => {
    expect(mayAsk(state({ days: 2 }), now, '1.0.0')).toBe(false);
    expect(mayAsk(state({ days: 0 }), now, '1.0.0')).toBe(false);
  });

  it('says no on the install day (the first session is on it)', () => {
    expect(mayAsk(state({ firstDay: '2026-12-20', days: 5 }), now, '1.0.0')).toBe(false);
    // The review day starts at 04:00: at 03:00 of the next date it is still the install day.
    expect(mayAsk(state({ firstDay: '2026-12-20', days: 5 }), at(2026, 12, 21, 3), '1.0.0')).toBe(false);
    expect(mayAsk(state({ firstDay: '2026-12-20', days: 5 }), at(2026, 12, 21, 5), '1.0.0')).toBe(true);
  });

  it('says no for 60 days after we asked', () => {
    expect(mayAsk(state({ asked: [now.getTime() - 59 * DAY], version: '0.9.0' }), now, '1.0.0')).toBe(false);
    expect(mayAsk(state({ asked: [now.getTime() - 60 * DAY], version: '0.9.0' }), now, '1.0.0')).toBe(true);
  });

  it('says no after 3 asks in the last 365 days', () => {
    const three = [now.getTime() - 300 * DAY, now.getTime() - 200 * DAY, now.getTime() - 100 * DAY];
    expect(mayAsk(state({ asked: three, version: '0.9.0' }), now, '1.0.0')).toBe(false);
    // The oldest is more than a year old: it does not count any more.
    const older = [now.getTime() - 366 * DAY, now.getTime() - 200 * DAY, now.getTime() - 100 * DAY];
    expect(mayAsk(state({ asked: older, version: '0.9.0' }), now, '1.0.0')).toBe(true);
  });

  it('says no again for the app version it was shown in', () => {
    const long = [now.getTime() - 90 * DAY];
    expect(mayAsk(state({ asked: long, version: '1.0.0' }), now, '1.0.0')).toBe(false);
    expect(mayAsk(state({ asked: long, version: '1.0.0' }), now, '1.1.0')).toBe(true);
  });
});

describe('roundDone and asked: what the phone keeps', () => {
  it('a new state starts on its review day with no days', () => {
    expect(newState(at(2026, 12, 1, 3))).toEqual({ firstDay: '2026-11-30', days: 0, lastDay: null, asked: [], version: null });
  });

  it('counts a review day once, however many rounds it has', () => {
    let s = newState(at(2026, 12, 1));
    s = roundDone(s, at(2026, 12, 1));
    s = roundDone(s, at(2026, 12, 1, 23));
    s = roundDone(s, at(2026, 12, 2, 3)); // before 04:00: still the review day of the 1st
    expect(s.days).toBe(1);
    s = roundDone(s, at(2026, 12, 2, 5));
    s = roundDone(s, at(2026, 12, 5));
    expect(s.days).toBe(3);
    expect(s.lastDay).toBe('2026-12-05');
  });

  it('keeps the asks of the last year and the version', () => {
    const now = at(2026, 12, 20);
    const s = asked(state({ asked: [now.getTime() - 400 * DAY, now.getTime() - 100 * DAY] }), now, '1.0.0');
    expect(s.asked).toEqual([now.getTime() - 100 * DAY, now.getTime()]);
    expect(s.version).toBe('1.0.0');
  });
});

const card = (id: string, over: Partial<ReviewCard> = {}) => ({ id, word: id, stage: 1, ...over }) as unknown as ReviewCard;
const items = (...ids: string[]): RoundItem[] => ids.map((id) => ({ kind: 'card', card: card(id) }));
const swipe = (id: string): Done => ({ key: id, cardId: id, kind: 'review' });
const answer = (id: string, right: boolean): Done => ({ key: `check:${id}`, cardId: id, kind: 'practice', right });

describe('wentWell: a round that went well', () => {
  const five = ['a', 'b', 'c', 'd', 'e'];

  it('yes when every word was Got it', () => {
    expect(wentWell({ items: items(...five), log: five.map(swipe) }, 0)).toBe(true);
  });

  it('a word that came back (Hard) is not a good one: 3 of 5 is enough, 2 of 5 is not', () => {
    // A Hard word comes back as a copy at the end of the round.
    expect(wentWell({ items: items(...five, 'a', 'b'), log: [...five, 'a', 'b'].map(swipe) }, 0)).toBe(true);
    expect(wentWell({ items: items(...five, 'a', 'b', 'c'), log: [...five, 'a', 'b', 'c'].map(swipe) }, 0)).toBe(false);
  });

  it('counts practice answers: right ones are good', () => {
    const wrong = five.map((id) => answer(id, false));
    expect(wentWell({ items: items(...five), log: [...five.map(swipe), ...wrong] }, 0)).toBe(false); // 5 of 10
    expect(wentWell({ items: items(...five), log: [...five.map(swipe), ...wrong.slice(0, 4), answer('e', true)] }, 0)).toBe(true); // 6 of 10
  });

  it('no when a swipe or an answer could not be saved in it', () => {
    expect(wentWell({ items: items(...five), log: five.map(swipe) }, 1)).toBe(false);
  });

  it('no for a very short round (fewer than 5 things done)', () => {
    expect(wentWell({ items: items('a', 'b'), log: ['a', 'b'].map(swipe) }, 0)).toBe(false);
    expect(wentWell({ items: [], log: [] }, 0)).toBe(false);
  });

  it('a look card (the word tapped on the widget) is not a Hard copy', () => {
    const list: RoundItem[] = [...items(...five), { kind: 'card', card: card('a', { lookOnly: true }) }];
    expect(wentWell({ items: list, log: five.map(swipe) }, 0)).toBe(true);
  });
});

const keep = (s: RateState) => KeyStore.setItemAsync(RATE_KEY, JSON.stringify(s));
// Rounds on two earlier review days: today's round is the third day.
const ready = (over: Partial<RateState> = {}) => keep(state({ days: 2, lastDay: '2026-12-19', ...over }));

function freshMocks() {
  jest.useFakeTimers();
  jest.clearAllMocks();
  review.isAvailableAsync.mockResolvedValue(true);
  review.hasAction.mockResolvedValue(true);
  review.requestReview.mockResolvedValue();
  mockNow = at(2026, 12, 20);
}

describe('maybeAskForReview', () => {
  beforeEach(async () => {
    freshMocks();
    await KeyStore.deleteItemAsync(RATE_KEY);
  });
  afterEach(() => jest.useRealTimers());

  const run = async (p: Parameters<typeof maybeAskForReview>[0]) => {
    const done = maybeAskForReview(p);
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS + 10);
    return done;
  };

  it('the key is cleared by a fresh install and by Delete account', () => {
    expect(SECURE_KEYS).toContain(RATE_KEY);
  });

  it("asks with the phone's own prompt after the wait, and remembers it", async () => {
    await ready();
    const done = maybeAskForReview({ well: true, version: '1.0.0' });
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS - 50);
    expect(review.requestReview).not.toHaveBeenCalled(); // the confetti is still on
    await jest.advanceTimersByTimeAsync(60);
    expect(await done).toBe(true);
    expect(review.requestReview).toHaveBeenCalledTimes(1);
    expect(await readRateState()).toMatchObject({ days: 3, lastDay: '2026-12-20', asked: [mockNow.getTime()], version: '1.0.0' });
    // The next good round does not ask again.
    expect(await run({ well: true, version: '1.0.0' })).toBe(false);
    expect(review.requestReview).toHaveBeenCalledTimes(1);
  });

  it('the first time on a phone: it only starts counting (the install day)', async () => {
    expect(await run({ well: true, version: '1.0.0' })).toBe(false);
    expect(await readRateState()).toEqual({ firstDay: '2026-12-20', days: 1, lastDay: '2026-12-20', asked: [], version: null });
    expect(review.requestReview).not.toHaveBeenCalled();
  });

  it('a round that did not go well counts its day and does not ask', async () => {
    await ready();
    expect(await run({ well: false, version: '1.0.0' })).toBe(false);
    expect((await readRateState()).days).toBe(3);
    expect(review.requestReview).not.toHaveBeenCalled();
  });

  it('does not ask when the learner already swiped on', async () => {
    await ready();
    expect(await run({ well: true, version: '1.0.0', still: () => false })).toBe(false);
    expect(review.requestReview).not.toHaveBeenCalled();
    expect((await readRateState()).asked).toEqual([]);
  });

  it('does not ask when the phone has no rating prompt (TestFlight, the web)', async () => {
    await ready();
    review.isAvailableAsync.mockResolvedValue(false);
    expect(await run({ well: true, version: '1.0.0' })).toBe(false);
    review.isAvailableAsync.mockResolvedValue(true);
    review.hasAction.mockResolvedValue(false);
    expect(await run({ well: true, version: '1.0.0' })).toBe(false);
    expect(review.requestReview).not.toHaveBeenCalled();
    expect((await readRateState()).asked).toEqual([]);
  });

  it('a prompt that fails is not remembered and breaks nothing', async () => {
    await ready();
    review.requestReview.mockRejectedValue(new Error('ERR_STORE_REVIEW_FAILED'));
    expect(await run({ well: true, version: '1.0.0' })).toBe(false);
    expect((await readRateState()).asked).toEqual([]);
  });

  it('a broken saved value starts again', async () => {
    await KeyStore.setItemAsync(RATE_KEY, '{oops');
    expect(await run({ well: true, version: '1.0.0' })).toBe(false);
    expect((await readRateState()).days).toBe(1);
  });
});

describe('watchRounds: the round card of the Review tab', () => {
  const end: RoundEnd = { counts: { newWords: 0, reviewed: 5, practiceRight: 0, practiceTotal: 0 }, kind: 'more', streakDays: 3, big: false, bigStreak: false, practiceLine: false, celebrated: false };
  const five = ['a', 'b', 'c', 'd', 'e'];
  let stop: () => void;

  beforeEach(async () => {
    freshMocks();
    resetSaves();
    await ready();
    setRound([]);
    stop = watchRounds();
  });
  afterEach(() => {
    stop();
    jest.useRealTimers();
  });

  const play = (ids: string[]) => {
    setRound(items(...ids));
    for (const id of ids) {
      record(swipe(id));
      swiped();
    }
  };

  it('asks after the round card of a good round came and its confetti is over', async () => {
    play(five);
    setPhase('end', end);
    setPhase('end', { ...end, celebrated: true }); // the confetti ran: the same round card
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS + 10);
    expect(review.requestReview).toHaveBeenCalledTimes(1);
  });

  it('does not ask when the learner swiped on to the next round before that', async () => {
    play(five);
    setPhase('end', end);
    await jest.advanceTimersByTimeAsync(1000);
    play(five); // the next round
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS);
    expect(review.requestReview).not.toHaveBeenCalled();
  });

  it("does not ask when Kai's message came after the round card", async () => {
    play(five);
    setPhase('end', end);
    await jest.advanceTimersByTimeAsync(1000);
    setPhase('kai');
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS);
    expect(review.requestReview).not.toHaveBeenCalled();
  });

  it('does not ask after a round with a swipe that could not be saved', async () => {
    play(five);
    noteFailedSave();
    setPhase('end', end);
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS + 10);
    expect(review.requestReview).not.toHaveBeenCalled();
    // The next round has no failed save: it may ask.
    play(five);
    setPhase('end', end);
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS + 10);
    expect(review.requestReview).toHaveBeenCalledTimes(1);
  });

  it('does not ask after a round with many Hard words', async () => {
    play(five);
    for (const id of ['a', 'b', 'c']) {
      cameBack(card(id));
      record(swipe(id));
      swiped();
    }
    setPhase('end', end);
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS + 10);
    expect(review.requestReview).not.toHaveBeenCalled();
  });

  it('the first time the tab is in view is kept as the install day', async () => {
    stop();
    await KeyStore.deleteItemAsync(RATE_KEY);
    stop = watchRounds();
    await jest.advanceTimersByTimeAsync(10);
    expect(await readRateState()).toEqual({ firstDay: '2026-12-20', days: 0, lastDay: null, asked: [], version: null });
    // Coming back another day does not move it.
    stop();
    mockNow = at(2026, 12, 22);
    stop = watchRounds();
    await jest.advanceTimersByTimeAsync(10);
    expect((await readRateState()).firstDay).toBe('2026-12-20');
  });

  it('does not ask for a round card that opens again (a restart, coming back to the tab)', async () => {
    setRound(items(...five), 'today', 5, { log: five.map(swipe), phase: 'end', end: { ...end, celebrated: true } });
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS + 10);
    expect(review.requestReview).not.toHaveBeenCalled();
  });

  it('does not ask when the tab was left before the wait was over', async () => {
    play(five);
    setPhase('end', end);
    await jest.advanceTimersByTimeAsync(1000);
    stop();
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS);
    expect(review.requestReview).not.toHaveBeenCalled();
  });
});
