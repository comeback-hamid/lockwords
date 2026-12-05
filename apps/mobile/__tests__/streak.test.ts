import { api } from '@/auth/boot';
import { SECURE_KEYS } from '@/auth/session-storage';
import { streakToShow } from '@/review/streak';

// Round 4 (part A2): the streak is a line on the round card, from 2 days; the first round card of a review day is known.
const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));
jest.mock('@/auth/boot', () => ({ api: { fetchSummary: jest.fn() } }));

const mockApi = jest.mocked(api);
const summary = (day: string, streakDays: number) => ({ day, name: null, streakDays, today: { words: 1, minutes: 1, gotIt: 1, tooEasy: 0, easy: 1, hard: 0, known: 0, stages: [2] } });

beforeEach(() => mockStore.clear());

test('the streak line on every round card from 2 days; the first round card of a day is known', async () => {
  mockApi.fetchSummary.mockResolvedValue(summary('2026-11-20', 13));
  expect(await streakToShow()).toEqual({ days: 13, firstToday: true });
  expect(await streakToShow()).toEqual({ days: 13, firstToday: false }); // the same day again: the line stays
  mockApi.fetchSummary.mockResolvedValue(summary('2026-11-21', 14));
  expect(await streakToShow()).toEqual({ days: 14, firstToday: true });
  expect(SECURE_KEYS).toContain('lockwords.streakShown'); // cleared on a fresh install
});

test('day 1 has no streak line, and a failed call shows nothing', async () => {
  mockApi.fetchSummary.mockResolvedValue(summary('2026-11-20', 1));
  expect(await streakToShow()).toEqual({ days: null, firstToday: true });
  mockApi.fetchSummary.mockRejectedValue(new Error('down'));
  expect(await streakToShow()).toBeNull();
});
