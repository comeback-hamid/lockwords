import { api } from '@/auth/boot';
import { Refused } from '@/api/refused';
import { resetSaves, saveCheck, saveSwipe } from '@/review/saver';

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
