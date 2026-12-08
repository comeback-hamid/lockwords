import { createApi } from '@/api/client';

// Hamid's bug of 2026-12-07: "Kai can't answer right now" after "Quiz me". When the server says the AI call failed
// (5xx: nothing was saved), the app asks once more by itself before it shows "Try again". A 429 or a 4xx is not asked again.
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const TURN = { userMessage: null, messages: [], options: [], action: null };
function apiWith(answers: Response[]) {
  const fetchMock = jest.fn(async (_req: Request) => answers.shift() ?? json({ error: 'kai_unavailable' }, 502));
  return { api: createApi({ baseUrl: 'http://api.test', getToken: async () => 'tok', fetch: fetchMock as unknown as typeof fetch }), fetchMock };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
const run = async <T>(p: Promise<T>) => {
  await jest.runAllTimersAsync();
  return p;
};

test('a failed AI call (502) is asked once more by itself; the second answer is used', async () => {
  const { api, fetchMock } = apiWith([json({ error: 'kai_unavailable' }, 502), json(TURN)]);
  expect(await run(api.sendKaiMessage('Quiz me'))).toEqual({ ok: true, turn: TURN });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test('two failures in a row: "failed", after exactly two tries', async () => {
  const { api, fetchMock } = apiWith([]);
  expect(await run(api.sendKaiAsked('bill', 'add_word'))).toEqual({ ok: false, error: 'failed' });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test('the same retry for the chat in Kai’s message (noticeId) and for a 503', async () => {
  const { api, fetchMock } = apiWith([json({}, 503), json(TURN)]);
  expect(await run(api.sendKaiMessage('yes', 'n1'))).toEqual({ ok: true, turn: TURN });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test('too many messages (429) and a bad request (400) are not asked again', async () => {
  const many = apiWith([json({ error: 'too_many_messages' }, 429)]);
  expect(await run(many.api.sendKaiMessage('x'))).toEqual({ ok: false, error: 'too_many_messages' });
  expect(many.fetchMock).toHaveBeenCalledTimes(1);
  const bad = apiWith([json({ error: 'bad_request' }, 400)]);
  expect(await run(bad.api.sendKaiMessage('x'))).toEqual({ ok: false, error: 'failed' });
  expect(bad.fetchMock).toHaveBeenCalledTimes(1);
});
