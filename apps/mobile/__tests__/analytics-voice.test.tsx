import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { requestRecordingPermissionsAsync } from 'expo-audio';

import { setClient, type Track } from '@/analytics';
import { createApi } from '@/api/client';
import { Composer } from '@/components/chat/composer';
import { takeSpokenSend } from '@/components/chat/spoken-send';
import { transcribeRecording } from '@/components/chat/voice';
import { forgetKaiSend, nextKaiSend } from '@/kai-tab/sent';

// Hamid, 2026-12-15: how many people talk to Kai with the mic, and how often it fails. Counted: the mic started, the
// words were written, it failed (and why), or it was thrown away. Never what was said.
jest.mock('@/components/chat/voice', () => ({ ...jest.requireActual('@/components/chat/voice'), transcribeRecording: jest.fn() }));
jest.mock('@/auth/boot', () => ({ api: { transcribe: jest.fn() } }));
const mockWrite = jest.mocked(transcribeRecording);
const mockAsk = jest.mocked(requestRecordingPermissionsAsync);

let events: [string, unknown?][] = [];
beforeEach(() => {
  jest.clearAllMocks();
  mockAsk.mockResolvedValue({ granted: true } as never);
  takeSpokenSend();
  forgetKaiSend();
  events = [];
  setClient({ capture: (event, props) => void events.push([event, props]), identify: () => {}, reset: () => {} });
});
afterEach(() => setClient(null));

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
async function speak() {
  await press('Voice message');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Stop recording' })).toBeOnTheScreen());
  await press('Stop recording');
}

test('spoken words: started, written with the seconds, and the sent message is marked as spoken', async () => {
  mockWrite.mockResolvedValue('my secret plan');
  let spoken: boolean | null = null;
  await render(<Composer where="kai" placeholder="Type" onSend={() => (spoken = takeSpokenSend())} maxLength={300} />);
  await speak();
  await waitFor(() => expect(screen.getByLabelText('Message').props.value).toBe('my secret plan'));
  expect(events).toEqual([
    ['voice_started', { where: 'kai' }],
    ['voice_written', { where: 'kai', seconds: expect.any(Number) }],
  ]);
  await press('Send');
  expect(spoken).toBe(true);
  expect(JSON.stringify(events)).not.toContain('secret');
});

test('typed words are not marked as spoken, also after a spoken message and after the spoken text was cleared', async () => {
  mockWrite.mockResolvedValue('hello');
  const seen: boolean[] = [];
  await render(<Composer where="kai" placeholder="Type" onSend={() => void seen.push(takeSpokenSend())} maxLength={300} />);
  await speak();
  await waitFor(() => expect(screen.getByLabelText('Message').props.value).toBe('hello'));
  await press('Send');
  await fireEvent.changeText(screen.getByLabelText('Message'), 'typed');
  await press('Send');
  await speak();
  await waitFor(() => expect(screen.getByLabelText('Message').props.value).toBe('hello'));
  await fireEvent.changeText(screen.getByLabelText('Message'), '');
  await fireEvent.changeText(screen.getByLabelText('Message'), 'typed too');
  await press('Send');
  expect(seen).toEqual([true, false, false]);
});

test('a failure says why: no permission, nothing heard, the server', async () => {
  await render(<Composer where="onboarding" placeholder="Type" onSend={jest.fn()} />);
  mockAsk.mockResolvedValueOnce({ granted: false } as never);
  await press('Voice message');
  await waitFor(() => expect(events).toEqual([['voice_failed', { where: 'onboarding', reason: 'no_permission' }]]));
  mockWrite.mockResolvedValueOnce('');
  await speak();
  await waitFor(() => expect(events.at(-1)).toEqual(['voice_failed', { where: 'onboarding', reason: 'heard_nothing' }]));
  mockWrite.mockRejectedValueOnce(new Error('down'));
  await speak();
  await waitFor(() => expect(events.at(-1)).toEqual(['voice_failed', { where: 'onboarding', reason: 'not_written' }]));
});

test('thrown away with X', async () => {
  await render(<Composer where="kai" placeholder="Type" onSend={jest.fn()} />);
  await press('Voice message');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel recording' })).toBeOnTheScreen());
  await press('Cancel recording');
  await waitFor(() => expect(events.map(([e]) => e)).toEqual(['voice_started', 'voice_cancelled']));
});

test('kai_message_sent says voice for a spoken message; a tapped option stays a tap', async () => {
  const seen: [string, Record<string, unknown>?][] = [];
  const api = createApi({ baseUrl: 'http://api.test', getToken: async () => 'tok', fetch: (async () => new Response(JSON.stringify({ userMessage: null, messages: [], options: [], action: null }), { status: 200, headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch, analytics: { track: ((e: string, p?: Record<string, unknown>) => void seen.push([e, p])) as Track, person: () => {} } });
  nextKaiSend({ tapped: false, voice: true });
  await api.sendKaiMessage('hello');
  nextKaiSend({ tapped: true, voice: false, kind: 'quiz' });
  await api.sendKaiMessage('Quiz me');
  expect(seen.map(([, p]) => p?.how)).toEqual(['voice', 'tap']);
});
