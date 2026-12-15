import { createApi } from '@/api/client';

// openspec: android-report-message. The report goes to our server; the message's text never goes to analytics.
const sent: Request[] = [];
const track = jest.fn();
const make = (status: number) =>
  createApi({ baseUrl: 'http://server', getToken: async () => 'token', analytics: { track, person: jest.fn() }, fetch: (async (r: Request) => (sent.push(r), new Response(status === 204 ? null : '{}', { status }))) as typeof fetch });

beforeEach(() => {
  sent.length = 0;
  track.mockClear();
});

test('reportMessage posts the report and says nothing to analytics', async () => {
  await make(204).reportMessage({ chat: 'kai_tab', text: 'Hola', translation: null, reason: 'wrong' });
  expect(sent[0]!.url).toBe('http://server/v1/kai/report');
  expect(await sent[0]!.json()).toEqual({ chat: 'kai_tab', text: 'Hola', reason: 'wrong' });
  expect(track).not.toHaveBeenCalled();
});

test('fetchReportFlag reads the server’s switch; a failed ask throws', async () => {
  const answer = (status: number, body: unknown) => createApi({ baseUrl: 'http://server', getToken: async () => 'token', fetch: (async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch });
  expect(await answer(200, { show: false }).fetchReportFlag()).toBe(false);
  expect(await answer(200, { show: true }).fetchReportFlag()).toBe(true);
  await expect(answer(404, {}).fetchReportFlag()).rejects.toThrow();
});

test.each([400, 404, 429, 500])('%s: it throws, so the sheet never says thank you', async (status) => {
  await expect(make(status).reportMessage({ chat: 'kai_tab', text: 'Hola', reason: 'other' })).rejects.toThrow();
});
