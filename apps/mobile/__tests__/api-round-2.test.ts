import { createApi } from '@/api/client';

// The calls of round 2 (docs/v2/round-2.md, parts 6 and 7).
const calls: { method: string; path: string; body: string }[] = [];
let answer: { status: number; body?: unknown } = { status: 200, body: {} };
const fetchMock = jest.fn(async (req: Request) => {
  calls.push({ method: req.method, path: new URL(req.url).pathname, body: await req.text() });
  return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), { status: answer.status, headers: { 'Content-Type': 'application/json' } });
});
const api = createApi({ baseUrl: 'http://api.test', getToken: async () => 'tok', fetch: fetchMock as unknown as typeof fetch });
const notice = { id: 'n1', kind: 'easy', step: 1, lines: [{ text: 'Is that right?' }], options: [{ key: 'yes', text: 'Yes, too easy' }] };

beforeEach(() => {
  calls.length = 0;
  answer = { status: 200, body: {} };
});

test('"Continue": POST /v1/review/next with no body gives the next round', async () => {
  answer = { status: 200, body: { items: [], cards: [], canLearnMore: false, canContinue: true } };
  expect((await api.nextRound()).canContinue).toBe(true);
  expect(calls).toEqual([{ method: 'POST', path: '/v1/review/next', body: '' }]);
});

test('"Continue" that the server refuses throws', async () => {
  answer = { status: 500, body: { error: 'x' } };
  await expect(api.nextRound()).rejects.toThrow();
});

test('Kai’s notice: the notice, or null when there is none', async () => {
  answer = { status: 200, body: { notice } };
  expect(await api.fetchKaiNotice()).toEqual(notice);
  answer = { status: 200, body: { notice: null } };
  expect(await api.fetchKaiNotice()).toBeNull();
  expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['GET /v1/kai/notice', 'GET /v1/kai/notice']);
});

test('the answer to a notice gives Kai’s next lines', async () => {
  answer = { status: 200, body: { lines: [{ text: 'OK, we keep going.' }] } };
  expect(await api.answerKaiNotice('n1', 'no')).toEqual([{ text: 'OK, we keep going.' }]);
  expect(calls).toEqual([{ method: 'POST', path: '/v1/kai/notice/n1/answer', body: '{"key":"no"}' }]);
});

test('an answer to a closed notice (409) throws with the status', async () => {
  answer = { status: 409, body: { error: 'notice_closed' } };
  await expect(api.answerKaiNotice('n1', 'yes')).rejects.toMatchObject({ status: 409 });
});

test('"seen" answers 204; anything else throws', async () => {
  answer = { status: 204 };
  await expect(api.seenKaiNotice('n1')).resolves.toBeUndefined();
  expect(calls).toEqual([{ method: 'POST', path: '/v1/kai/notice/n1/seen', body: '' }]);
  answer = { status: 404, body: { error: 'not_found' } };
  await expect(api.seenKaiNotice('n1')).rejects.toThrow();
});
