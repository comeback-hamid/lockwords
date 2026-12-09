import { createApi } from '@/api/client';

// Round 5 (docs/v2/contract.md 13): the Kai tab's calls.
const json = (body: unknown, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
function apiWith(answer: (req: Request, body: unknown) => Response) {
  const seen: { method: string; path: string; body: unknown }[] = [];
  const fetchMock = jest.fn(async (req: Request) => {
    const text = req.method === 'GET' ? '' : await req.text();
    const body = text ? JSON.parse(text) : undefined;
    seen.push({ method: req.method, path: new URL(req.url).pathname, body });
    return answer(req, body);
  });
  return { api: createApi({ baseUrl: 'http://api.test', getToken: async () => 'tok', fetch: fetchMock as unknown as typeof fetch }), seen };
}
const TURN = { userMessage: null, messages: [], options: [], action: null };

test('a message typed in the Kai tab is a tab turn', async () => {
  const { api, seen } = apiWith(() => json({ ...TURN, review: { cardId: 'c', word: 'w', good: true, counted: true, stage: 2 } }));
  const result = await api.sendKaiMessage('hello');
  expect(seen[0]).toEqual({ method: 'POST', path: '/v1/kai/chat/turns', body: { text: 'hello', tab: true, manyWords: true } }); // build 12: every tab turn says the app can show several words
  expect(result.ok && (result.turn as { review?: unknown }).review).toEqual({ cardId: 'c', word: 'w', good: true, counted: true, stage: 2 });
});

test('a message in Kai’s message chat (noticeId) is not a tab turn', async () => {
  const { api, seen } = apiWith(() => json(TURN));
  await api.sendKaiMessage('yes', 'n1');
  expect(seen[0]!.body).toEqual({ text: 'yes', noticeId: 'n1' });
});

test('an answer to the app’s own question carries asked', async () => {
  const { api, seen } = apiWith(() => json(TURN));
  await api.sendKaiAsked('negotiate', 'add_word');
  expect(seen[0]!.body).toEqual({ text: 'negotiate', tab: true, asked: 'add_word', manyWords: true });
});

test('too many messages is told apart from a failure', async () => {
  const { api } = apiWith(() => json({ error: 'too_many_messages' }, 429));
  expect(await api.sendKaiAsked('x', 'make_deck')).toEqual({ ok: false, error: 'too_many_messages' });
});

test('the opener, the dot and the tab_opened event', async () => {
  const opener = { opener: { id: 'o', kind: 'quiz', day: '2026-12-05', answered: false }, messages: [], removed: ['m0'] };
  const { api, seen } = apiWith((req) => (req.url.endsWith('/opener') ? json(opener) : req.url.endsWith('/dot') ? json({ dot: true, opener: 'new', notice: false }) : new Response(null, { status: 204 })));
  expect(await api.fetchKaiOpener()).toEqual(opener);
  expect(await api.fetchKaiDot()).toEqual({ dot: true, opener: 'new', notice: false });
  await api.kaiTabOpened();
  expect(seen.map((s) => `${s.method} ${s.path}`)).toEqual(['POST /v1/kai/opener', 'GET /v1/kai/dot', 'POST /v1/kai/events']);
  expect(seen[2]!.body).toEqual({ name: 'tab_opened' });
});

test('a failed event is quiet', async () => {
  const { api } = apiWith(() => {
    throw new Error('offline');
  });
  await expect(api.kaiTabOpened()).resolves.toBeUndefined();
});
