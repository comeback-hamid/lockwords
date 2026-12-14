import * as StoreReview from 'expo-store-review';

import type { ReviewCard } from '@/api/client';
import { setClient } from '@/analytics';
import * as KeyStore from '@/platform/key-store';
import { ASK_WAIT_MS, DAY_ONE_WAIT_MS, maybeAskForReview, watchRounds } from '@/rate/ask';
import { askReason, type RateState } from '@/rate/rule';
import { RATE_KEY, readRateState } from '@/rate/state';
import { record, setPhase, setRound, swiped, type SessionEnd } from '@/review/round-store';
import type { Done } from '@/review/rounds';
import { resetSaves } from '@/review/saver';
import type { RoundItem } from '@/review/types';

// Hamid, 2026-12-14: "show rate and review right after the first review of users, before the paywall. If they didn't
// rate, ask them more on day one." The first ask comes when the learner goes on from the Day 1 card; on the same review
// day one more ask after the next reached goal (2 at most on day one); then the old rules (a good session, 60 days
// apart, 3 a year). docs/product.md 7.2 "Rate the app".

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
const fresh = (over: Partial<RateState> = {}): RateState => ({ firstDay: '2026-12-20', days: 0, lastDay: null, asked: [], version: null, ...over });
const events: { name: string; props?: Record<string, unknown> }[] = [];

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  events.length = 0;
  setClient({ capture: (name, props) => void events.push({ name, props }), identify: () => {}, reset: () => {} });
  review.isAvailableAsync.mockResolvedValue(true);
  review.hasAction.mockResolvedValue(true);
  review.requestReview.mockResolvedValue();
  mockNow = at(2026, 12, 20);
  await KeyStore.deleteItemAsync(RATE_KEY);
});
afterEach(() => {
  setClient(null);
  jest.useRealTimers();
});

describe('askReason: the rule', () => {
  const now = at(2026, 12, 20);

  it('the very first goal (the Day 1 card) asks, whatever the round was like, on the install day', () => {
    expect(askReason(fresh(), now, '1.0.0', { dayOne: true, well: false })).toBe('first_round');
  });

  it('the Day 1 card asks only once on a phone', () => {
    expect(askReason(fresh({ first: '2026-12-20', asked: [now.getTime() - 1000] }), now, '1.0.0', { dayOne: true, well: true })).toBeNull();
  });

  it('on the same review day one more ask after the next goal; never a third', () => {
    const once = fresh({ first: '2026-12-20', asked: [now.getTime() - 3_600_000] });
    expect(askReason(once, now, '1.0.0', { dayOne: false, well: false })).toBe('day_one_again');
    const twice = fresh({ first: '2026-12-20', asked: [now.getTime() - 3_600_000, now.getTime() - 60_000] });
    expect(askReason(twice, now, '1.0.0', { dayOne: false, well: true })).toBeNull();
  });

  it('the next review day: the old rules (a good session, 3 review days, 60 days after the last ask)', () => {
    const asks = [at(2026, 12, 20).getTime(), at(2026, 12, 20, 12).getTime()];
    const later = fresh({ first: '2026-12-20', asked: asks, days: 5 });
    expect(askReason(later, at(2026, 12, 21), '1.0.0', { dayOne: false, well: true })).toBeNull(); // 60 days not over
    expect(askReason(later, new Date(asks[1]! + 60 * DAY), '1.0.0', { dayOne: false, well: true })).toBe('regular'); // the day-one asks keep no version
    expect(askReason(later, new Date(asks[1]! + 60 * DAY), '1.0.0', { dayOne: false, well: false })).toBeNull();
  });

  it('a learner from before this rule (no Day 1 ask kept) keeps the old rules', () => {
    expect(askReason(fresh({ firstDay: '2026-12-01', days: 3 }), now, '1.0.0', { dayOne: false, well: true })).toBe('regular');
    expect(askReason(fresh({ firstDay: '2026-12-01', days: 2 }), now, '1.0.0', { dayOne: false, well: true })).toBeNull();
  });
});

describe('maybeAskForReview: the reason goes with the event', () => {
  it('first_round: asks after the short wait and keeps the day; the version is not used up', async () => {
    const done = maybeAskForReview({ well: false, dayOne: true, version: '1.0.0' });
    await jest.advanceTimersByTimeAsync(DAY_ONE_WAIT_MS + 10);
    expect(await done).toBe(true);
    expect(review.requestReview).toHaveBeenCalledTimes(1);
    expect(await readRateState()).toMatchObject({ first: '2026-12-20', asked: [mockNow.getTime()], version: null, days: 1 });
    expect(events).toContainEqual({ name: 'review_prompt_shown', props: { reason: 'first_round' } });
  });

  it('day_one_again after the next goal the same day, then nothing more that day', async () => {
    await KeyStore.setItemAsync(RATE_KEY, JSON.stringify(fresh({ first: '2026-12-20', asked: [mockNow.getTime()], days: 1, lastDay: '2026-12-20' })));
    mockNow = at(2026, 12, 20, 18);
    let done = maybeAskForReview({ well: false, version: '1.0.0' });
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS + 10);
    expect(await done).toBe(true);
    expect(events).toContainEqual({ name: 'review_prompt_shown', props: { reason: 'day_one_again' } });
    mockNow = at(2026, 12, 20, 20);
    done = maybeAskForReview({ well: true, version: '1.0.0' });
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS + 10);
    expect(await done).toBe(false);
    expect(review.requestReview).toHaveBeenCalledTimes(1); // the first ask of the day was kept before this test
  });

  it('never on the web or TestFlight (the phone has no prompt): nothing is kept as asked', async () => {
    review.isAvailableAsync.mockResolvedValue(false);
    const done = maybeAskForReview({ well: true, dayOne: true, version: '1.0.0' });
    await jest.advanceTimersByTimeAsync(DAY_ONE_WAIT_MS + 10);
    expect(await done).toBe(false);
    expect((await readRateState()).asked).toEqual([]);
  });
});

describe('watchRounds: the Day 1 card', () => {
  const card = (id: string) => ({ id, word: id, stage: 1 }) as unknown as ReviewCard;
  const items = (...ids: string[]): RoundItem[] => ids.map((id) => ({ kind: 'card', card: card(id) }));
  const swipe = (id: string): Done => ({ key: id, cardId: id, kind: 'review' });
  const dayOne: SessionEnd = { minutes: 2, extra: false, dayOne: true, streakDays: 1, streakFrom: 0, planted: [], watered: [], card: 0, celebrated: false, stamp: '1' };
  const three = ['a', 'b', 'c'];
  let stop: () => void;

  beforeEach(() => {
    resetSaves();
    // The first session ran full screen: the Review tab opens on its Day 1 card.
    setRound(items(...three), 'today', 3, { log: three.map(swipe), phase: 'end', end: dayOne });
    stop = watchRounds();
  });
  afterEach(() => stop());

  it('not while the Day 1 card shows; right after the learner goes on from it', async () => {
    setPhase('end', { ...dayOne, celebrated: true }); // its confetti
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS + 10);
    expect(review.requestReview).not.toHaveBeenCalled();
    setPhase('end', { ...dayOne, celebrated: true, card: 1 }); // swiped on to the planted card
    await jest.advanceTimersByTimeAsync(DAY_ONE_WAIT_MS + 10);
    expect(review.requestReview).toHaveBeenCalledTimes(1);
    expect(events).toContainEqual({ name: 'review_prompt_shown', props: { reason: 'first_round' } });
  });

  it('a round that opens before the wait is over: no prompt in the middle of it', async () => {
    setPhase('end', { ...dayOne, celebrated: true, card: 1 });
    setRound(items('d', 'e'));
    await jest.advanceTimersByTimeAsync(DAY_ONE_WAIT_MS + 10);
    expect(review.requestReview).not.toHaveBeenCalled();
  });

  it('the next goal the same day asks once more', async () => {
    setPhase('end', { ...dayOne, celebrated: true, card: 1 });
    await jest.advanceTimersByTimeAsync(DAY_ONE_WAIT_MS + 10);
    mockNow = at(2026, 12, 20, 18);
    setRound(items('d', 'e'));
    for (const id of ['d', 'e']) {
      record(swipe(id));
      swiped();
    }
    setPhase('end', { ...dayOne, dayOne: false, card: 0, stamp: '2' });
    await jest.advanceTimersByTimeAsync(ASK_WAIT_MS + 10);
    expect(review.requestReview).toHaveBeenCalledTimes(2);
    expect(events.map((e) => e.props?.reason)).toEqual(['first_round', 'day_one_again']);
  });
});
