import { createApi } from '@/api/client';
import { limitOf } from '@/api/limits';

// 2026-12-15: a call on a dead connection stayed open for minutes and kept one of Android's 5 places per server, so the
// next cards waited behind dead calls.
const never = jest.fn((_: Request, init?: RequestInit) => new Promise<Response>((_ok, fail) => init?.signal?.addEventListener('abort', () => fail(new Error('aborted')))));
const api = createApi({ baseUrl: 'https://api.test', getToken: async () => null, fetch: never as unknown as typeof fetch });
beforeEach(() => void (jest.useFakeTimers(), never.mockClear()));
afterEach(() => jest.useRealTimers());

const ends = async (call: Promise<unknown>, ms: number) => {
  let over = false;
  void call.then(() => {}, () => void (over = true));
  await jest.advanceTimersByTimeAsync(ms - 1_000);
  expect(over).toBe(false);
  await jest.advanceTimersByTimeAsync(2_000);
  expect(over).toBe(true);
};

test('a swipe and the practice time are cancelled after 10 seconds', async () => {
  await ends(api.swipeCard('c1', 'got_it'), 10_000);
  await ends(api.savePracticeTime(30), 10_000);
});
test('the next cards, Undo and everything that is read are cancelled after 20 seconds', async () => {
  await ends(api.nextRound(), 20_000);
  await ends(api.undoSwipe(), 20_000);
  await ends(api.fetchKaiNotice(), 20_000);
});
test('calls that wait for the AI have no limit', () => {
  for (const path of ['/v1/kai/chat/turns', '/v1/checks/k1/answer', '/v1/voices/word', '/v1/plan']) expect(limitOf('POST', `https://api.test${path}`)).toBeNull();
});
