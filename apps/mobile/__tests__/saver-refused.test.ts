import { api } from '@/auth/boot';
import { Refused } from '@/api/refused';
import { resetSaves, RETRY_WAITS_MS, saveCheck, saveSwipe } from '@/review/saver';

// Code review 2026-12-02 (docs/v2/code-review.md, A1): a swipe the server already saved (a slow first send that the
// saver gave up on, then sent again) is answered 409. Retrying it, or giving the card back, made a round that never
// ended. A refusal is final: it is not tried again, and "already there" or "gone" counts as done.
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), answerCheck: jest.fn() } }));
const mockApi = jest.mocked(api);

beforeEach(() => {
  jest.clearAllMocks();
  resetSaves();
});

test('409 (already swiped today) and 404 (the word is gone) count as saved, after one try', async () => {
  mockApi.swipeCard.mockRejectedValueOnce(new Refused(409));
  expect(await saveSwipe('c1', 'got_it')).toBe('saved');
  mockApi.swipeCard.mockRejectedValueOnce(new Refused(404));
  expect(await saveSwipe('c2', 'got_it')).toBe('saved');
  expect(mockApi.swipeCard).toHaveBeenCalledTimes(2);
});

test('another refusal (400) is not tried again and is not saved', async () => {
  mockApi.swipeCard.mockRejectedValueOnce(new Refused(400));
  expect(await saveSwipe('c1', 'got_it')).toBeNull();
  expect(mockApi.swipeCard).toHaveBeenCalledTimes(1);
});

test('a network error or a 5xx is still tried again', async () => {
  mockApi.swipeCard.mockRejectedValueOnce(new Error('network')).mockRejectedValueOnce(new Refused(502)).mockResolvedValueOnce({ id: 'c1', stage: 2, known: false, hard: false, backInDays: 3, again: false });
  expect(await saveSwipe('c1', 'got_it')).toMatchObject({ stage: 2 });
  expect(mockApi.swipeCard).toHaveBeenCalledTimes(3);
});

test('a check answer for a check that is gone (404) counts as saved', async () => {
  mockApi.answerCheck.mockRejectedValueOnce(new Refused(404));
  expect(await saveCheck('k1', 0)).toBe('saved');
  expect(mockApi.answerCheck).toHaveBeenCalledTimes(1);
});

// Found on Android (2026-12-06): "Could not save" twice at the end of a round, then the same swipe saved. Three tries
// in about 2 s gave up during a short outage (the live server was restarting for a deploy at the time). The tries now
// spread over 15 s or more, so a server restart or a network blip does not give the card back.
test('a save that fails four times (a server restarting) is still saved on the fifth try', async () => {
  const ok = { id: 'c1', stage: 2, known: false, hard: false, backInDays: 3, again: false };
  mockApi.swipeCard
    .mockRejectedValueOnce(new Error('network'))
    .mockRejectedValueOnce(new Refused(502))
    .mockRejectedValueOnce(new Refused(503))
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValueOnce(ok);
  expect(await saveSwipe('c1', 'got_it')).toMatchObject({ stage: 2 });
  expect(mockApi.swipeCard).toHaveBeenCalledTimes(5);
});

test('the tries wait 15 s or more in all before a save gives up', () => {
  expect(RETRY_WAITS_MS.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(15_000);
});
