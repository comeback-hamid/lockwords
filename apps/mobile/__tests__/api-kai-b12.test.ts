import { createApi } from '@/api/client';

// Build 12, the Kai chat (docs/v2/contract.md 13g to 13i): what the app sends.
const calls: { method: string; path: string; body: string }[] = [];
let answer: { status: number; body?: unknown } = { status: 200, body: {} };
const fetchMock = jest.fn(async (req: Request) => {
  calls.push({ method: req.method, path: new URL(req.url).pathname, body: await req.text() });
  return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), { status: answer.status, headers: { 'Content-Type': 'application/json' } });
});
const api = createApi({ baseUrl: 'http://api.test', getToken: async () => 'tok', fetch: fetchMock as unknown as typeof fetch });
const turn = { userMessage: null, messages: [], options: [], action: null };

beforeEach(() => {
  calls.length = 0;
  answer = { status: 200, body: turn };
});

test('every Kai tab turn says the app can show several words (manyWords)', async () => {
  await api.sendKaiMessage('Add these: pan, queso');
  await api.sendKaiAsked('football', 'make_deck');
  expect(calls.map((c) => JSON.parse(c.body))).toEqual([
    { text: 'Add these: pan, queso', tab: true, manyWords: true },
    { text: 'football', tab: true, asked: 'make_deck', manyWords: true },
  ]);
  expect(calls.every((c) => c.method === 'POST' && c.path === '/v1/kai/chat/turns')).toBe(true);
});

test('text typed in Kai’s round message is not a tab turn: no manyWords', async () => {
  await api.sendKaiMessage('Why?', 'n1');
  expect(JSON.parse(calls[0]!.body)).toEqual({ text: 'Why?', noticeId: 'n1' });
});

test('the first text after the Kai button on a card goes with the card', async () => {
  await api.sendKaiAboutCard('Make a sentence with “tip”', 'c1');
  expect(JSON.parse(calls[0]!.body)).toEqual({ text: 'Make a sentence with “tip”', tab: true, cardId: 'c1', manyWords: true });
});

test('"Add all": one call for the line, and the words come back', async () => {
  const words = [{ word: 'pan', deckId: 'r', deckTitle: 'Random words', count: 1, already: false }];
  answer = { status: 200, body: { words } };
  expect(await api.addKaiWords('m1')).toEqual({ words });
  expect(calls).toEqual([{ method: 'POST', path: '/v1/kai/chat/messages/m1/add-words', body: '' }]);
});

test('"Add all" that the server refuses throws', async () => {
  answer = { status: 409, body: { error: 'no_word' } };
  await expect(api.addKaiWords('m1')).rejects.toThrow();
});

test('an answer to Kai’s round message takes the option’s text with it; without a text only the key goes', async () => {
  answer = { status: 200, body: { lines: [] } };
  await api.answerKaiNotice('n1', 'yes', 'Yes, too easy');
  await api.replyKaiNotice('n2', 'no', 'No, keep them');
  await api.replyKaiNotice('n3', 'ok');
  expect(calls).toEqual([
    { method: 'POST', path: '/v1/kai/notice/n1/answer', body: '{"key":"yes","text":"Yes, too easy"}' },
    { method: 'POST', path: '/v1/kai/notice/n2/reply', body: '{"key":"no","text":"No, keep them"}' },
    { method: 'POST', path: '/v1/kai/notice/n3/reply', body: '{"key":"ok"}' },
  ]);
});
