import { api } from '@/auth/boot';
import { forgetPlan, keepDeck, keepPlan, keptDeck, keptPlan, preloadPlan } from '@/decks/plan-cache';

// Build 12 feedback, item 105 (Hamid, 2026-12-09): no loading line when the Decks tab or a deck opens. The plan and its
// first decks are read ahead and kept in memory.
jest.mock('@/auth/boot', () => ({ api: { fetchPlan: jest.fn(), fetchDeck: jest.fn() } }));
const mockApi = jest.mocked(api);
const deck = (id: string) => ({ id, title: id, cards: [] }) as unknown as Awaited<ReturnType<typeof api.fetchDeck>>;
const plan = (ids: string[]) => ({ decks: ids.map((id) => ({ id })), deckCount: ids.length }) as unknown as NonNullable<Awaited<ReturnType<typeof api.fetchPlan>>>;

beforeEach(() => {
  jest.clearAllMocks();
  forgetPlan();
});

test('nothing read yet: no kept plan (undefined, not "no plan")', () => {
  expect(keptPlan()).toBeUndefined();
  expect(keptDeck('a')).toBeUndefined();
});

test('reading ahead keeps the plan and the words of its first three decks', async () => {
  mockApi.fetchPlan.mockResolvedValue(plan(['a', 'b', 'c', 'd', 'e']));
  mockApi.fetchDeck.mockImplementation(async (id: string) => deck(id));
  await preloadPlan(api);
  expect(keptPlan()?.deckCount).toBe(5);
  expect(mockApi.fetchDeck.mock.calls.map((c) => c[0])).toEqual(['a', 'b', 'c']);
  expect(keptDeck('b')?.id).toBe('b');
  expect(keptDeck('d')).toBeUndefined();
});

test('a learner with no plan: null is kept, so the tab shows "Make my plan" at once', async () => {
  mockApi.fetchPlan.mockResolvedValue(null);
  await preloadPlan(api);
  expect(keptPlan()).toBeNull();
  expect(mockApi.fetchDeck).not.toHaveBeenCalled();
});

test('a failed read never throws and keeps what was there', async () => {
  keepPlan(plan(['a']));
  mockApi.fetchPlan.mockRejectedValue(new Error('offline'));
  await expect(preloadPlan(api)).resolves.toBeUndefined();
  expect(keptPlan()?.deckCount).toBe(1);
});

test('one deck that fails does not lose the others', async () => {
  mockApi.fetchPlan.mockResolvedValue(plan(['a', 'b']));
  mockApi.fetchDeck.mockImplementation(async (id: string) => (id === 'a' ? Promise.reject(new Error('no')) : deck(id)));
  await preloadPlan(api);
  expect(keptDeck('a')).toBeUndefined();
  expect(keptDeck('b')?.id).toBe('b');
});

test('two calls at once read once', async () => {
  mockApi.fetchPlan.mockResolvedValue(plan([]));
  await Promise.all([preloadPlan(api), preloadPlan(api)]);
  expect(mockApi.fetchPlan).toHaveBeenCalledTimes(1);
});

test('Delete account forgets everything, also a read that is still on its way', async () => {
  let done: (p: ReturnType<typeof plan>) => void = () => {};
  mockApi.fetchPlan.mockReturnValue(new Promise((resolve) => (done = resolve)));
  const reading = preloadPlan(api);
  keepDeck(deck('x'));
  forgetPlan();
  done(plan(['a']));
  await reading;
  expect(keptPlan()).toBeUndefined();
  expect(keptDeck('x')).toBeUndefined();
});
