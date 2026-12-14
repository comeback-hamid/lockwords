import type { Track } from '@/analytics';
import { createApi } from '@/api/client';
import { forgetKaiSend, nextKaiSend } from '@/kai-tab/sent';

// Kai chat step 1, part B (Hamid, 2026-12-14; openspec/changes/kai-note-talk, docs/events.md): what the app counts in
// the talk after Kai's note. The Kai tab says how the next message is sent (a tap on an option with its kind, or
// typed); the client puts it on `kai_message_sent` and records the judged sentence, the closing and "Keep going".
// No Kai line and no learner text is in an event.
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
type Seen = [event: string, props?: Record<string, unknown>];
let seen: Seen[] = [];
const apiWith = (answer: unknown, status = 200) =>
  createApi({ baseUrl: 'http://api.test', getToken: async () => 'tok', fetch: jest.fn(async () => json(answer, status)) as unknown as typeof fetch, analytics: { track: ((event: string, props?: Record<string, unknown>) => void seen.push(props === undefined ? [event] : [event, props])) as Track, person: () => {} } });
const TURN = { userMessage: null, messages: [], options: [], action: null };
const events = () => seen;
const named = (name: string) => seen.filter(([n]) => n === name);

beforeEach(() => {
  seen = [];
  forgetKaiSend();
});

test('a tapped option: how, the option’s kind and the turn’s number are on kai_message_sent', async () => {
  const api = apiWith({ ...TURN, turn: 1 });
  nextKaiSend({ tapped: true, kind: 'example' });
  await api.sendKaiMessage('Show me an example');
  expect(events()).toEqual([['kai_message_sent', { where: 'tab', ok: true, error: null, how: 'tap', option_kind: 'example', turn: 1 }]]);
  expect(JSON.stringify(events())).not.toContain('Show me');
});

test('a typed message: how is typed, and there is no option kind', async () => {
  const api = apiWith({ ...TURN, turn: 2 });
  nextKaiSend({ tapped: false });
  await api.sendKaiMessage('what is a journey?');
  expect(events()).toEqual([['kai_message_sent', { where: 'tab', ok: true, error: null, how: 'typed', turn: 2 }]]);
});

test('an older server with no kinds and no turn number: how only, and nothing fails', async () => {
  const api = apiWith({ ...TURN, choices: [{ text: 'Tell me more', translation: null, action: null }] });
  nextKaiSend({ tapped: true, kind: undefined });
  const result = await api.sendKaiMessage('Tell me more');
  expect(result.ok).toBe(true);
  expect(events()).toEqual([['kai_message_sent', { where: 'tab', ok: true, error: null, how: 'tap' }]]);
});

test('what the tab said is used for one message only', async () => {
  const api = apiWith(TURN);
  nextKaiSend({ tapped: true, kind: 'quiz' });
  await api.sendKaiMessage('Quiz me');
  await api.sendKaiMessage('hello');
  expect(events().map(([, p]) => p)).toEqual([expect.objectContaining({ how: 'tap', option_kind: 'quiz' }), { where: 'tab', ok: true, error: null }]);
});

test('a judged sentence is counted once, with good and counted', async () => {
  const api = apiWith({ ...TURN, review: { cardId: 'c1', word: 'trip', good: true, counted: false, stage: 2 } });
  nextKaiSend({ tapped: false });
  await api.sendKaiMessage('I took a trip to Paris.');
  expect(named('kai_sentence_judged')).toEqual([['kai_sentence_judged', { good: true, counted: false }]]);
  expect(JSON.stringify(events())).not.toContain('Paris');
});

test('a closing (one option, "Keep going") is counted with its turns', async () => {
  const api = apiWith({ ...TURN, turn: 3, choices: [{ text: 'Keep going', translation: null, action: null, kind: 'go_on' }] });
  nextKaiSend({ tapped: false });
  await api.sendKaiMessage('and then?');
  expect(named('kai_chat_closed')).toEqual([['kai_chat_closed', { turns: 3 }]]);
  expect(named('kai_chat_went_on')).toEqual([]);
});

test('an answer with more options, or one option of another kind, is no closing', async () => {
  const two = apiWith({ ...TURN, turn: 3, choices: [{ text: 'Keep going', translation: null, action: null, kind: 'go_on' }, { text: 'Quiz me', translation: null, action: null, kind: 'quiz' }] });
  await two.sendKaiMessage('x');
  const other = apiWith({ ...TURN, choices: [{ text: 'Show my plan', translation: null, action: 'show_plan' }] });
  await other.sendKaiMessage('y');
  expect(named('kai_chat_closed')).toEqual([]);
});

test('a tap on "Keep going" is counted', async () => {
  const api = apiWith(TURN);
  nextKaiSend({ tapped: true, kind: 'go_on' });
  await api.sendKaiMessage('Keep going');
  expect(named('kai_chat_went_on')).toEqual([['kai_chat_went_on']]);
  expect(named('kai_message_sent')[0]![1]).toMatchObject({ how: 'tap', option_kind: 'go_on' });
});

test('a message that failed counts no sentence, closing or going on', async () => {
  const api = apiWith({ error: 'too_many_messages' }, 429);
  nextKaiSend({ tapped: true, kind: 'go_on' });
  await api.sendKaiMessage('Keep going');
  expect(named('kai_message_sent')).toEqual([['kai_message_sent', { where: 'tab', ok: false, error: 'too_many_messages', how: 'tap', option_kind: 'go_on' }]]);
  expect(events().filter(([n]) => ['kai_sentence_judged', 'kai_chat_closed', 'kai_chat_went_on'].includes(n))).toEqual([]);
});
