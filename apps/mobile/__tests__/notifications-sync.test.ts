import { router } from 'expo-router';

import { api } from '@/auth/boot';
import { setMe } from '@/auth/me-store';
import { SECURE_KEYS } from '@/auth/session-storage';
import { setLanguage } from '@/i18n';
import * as device from '@/notifications/device';
import { forgetReminders, getKept, loadKept, noteRoundEnd, notNow, REMINDER_KEY, reminderOn, resetRemindersForTests, startReminders, syncReminders, turnOff, turnOn } from '@/notifications/sync';
import { setPhase, setRound, type RoundEnd } from '@/review/round-store';
import { tapped } from '@/widgets/tapped';

// The daily word reminder (feedback item 121): what the phone keeps and when the waiting notifications are made again.
const mockStore = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));
jest.mock('@/auth/boot', () => ({ api: { fetchNotificationWords: jest.fn() } }));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
jest.mock('@/notifications/device', () => ({
  supported: true,
  permission: jest.fn(async () => 'granted'),
  askPermission: jest.fn(async () => 'granted'),
  cancelAll: jest.fn(async () => {}),
  replaceAll: jest.fn(async () => {}),
  quietInApp: jest.fn(),
  onOpened: jest.fn(() => () => {}),
}));

const mockApi = jest.mocked(api);
const mockDevice = jest.mocked(device);
const NOW = new Date(2026, 11, 9, 10, 0);
const words = ['2026-12-09', '2026-12-10', '2026-12-11'].map((day, i) => ({ day, cardId: `c${i + 1}`, word: `w${i + 1}`, translation: `t${i + 1}`, kind: 'hard' as const }));
const keep = (kept: object) => mockStore.set(REMINDER_KEY, JSON.stringify(kept));
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  resetRemindersForTests();
  setLanguage('en');
  setMe({ id: 'me', isGuest: true, createdAt: '' });
  mockApi.fetchNotificationWords.mockResolvedValue({ language: 'target', words });
  mockDevice.permission.mockResolvedValue('granted');
  mockDevice.askPermission.mockResolvedValue('granted');
});

test('the kept key is cleared on a fresh install', () => {
  expect(SECURE_KEYS).toContain(REMINDER_KEY);
});

test('reminders off (the start): nothing is read from the server and nothing waits', async () => {
  await syncReminders(() => NOW);
  expect(mockApi.fetchNotificationWords).not.toHaveBeenCalled();
  expect(mockDevice.replaceAll).not.toHaveBeenCalled();
  expect(mockDevice.cancelAll).toHaveBeenCalledTimes(1);
});

// b20-practice-minutes: the one title "Do you remember this word?" became texts that take turns a day each, with the
// minutes. Hamid, 2026-12-14: 7 texts (days since 2026-01-01 modulo 7), and no kept minutes = the 2-minute promise
// (it said 4 to someone who promised 2).
test('reminders on: the server’s words replace what waited, one a day at 19:00, the day’s text in the app’s language', async () => {
  keep({ on: true, asked: true });
  await syncReminders(() => NOW);
  expect(mockDevice.replaceAll).toHaveBeenCalledTimes(1);
  expect(mockDevice.replaceAll.mock.calls[0]![0]).toEqual([
    { title: 'Do you remember “w1”?', body: 'Give it at least 2 minutes today.', at: new Date(2026, 11, 9, 19), cardId: 'c1' },
    { title: 'Your 2-minute promise', body: 'You promised 2 minutes a day. Keep it today?', at: new Date(2026, 11, 10, 19), cardId: 'c2' },
    { title: 'Do you know what “w3” means?', body: 'Tap to find out.', at: new Date(2026, 11, 11, 19), cardId: 'c3' },
  ]);
  setLanguage('es');
  await syncReminders(() => NOW);
  expect(mockDevice.replaceAll.mock.calls[1]![0][0]!.title).not.toBe('Do you remember “w1”?');
  expect(mockDevice.replaceAll.mock.calls[1]![0][0]!.title).toContain('w1'); // the word itself is never translated
});

test('the learner’s own saved minutes are used', async () => {
  keep({ on: true, asked: true, minutes: 3 });
  await syncReminders(() => NOW);
  expect(mockDevice.replaceAll.mock.calls[0]![0][1]!.body).toBe('You promised 3 minutes a day. Keep it today?');
});

test('a round finished today: today’s reminder is not scheduled', async () => {
  keep({ on: true, asked: true, doneDay: '2026-12-09' });
  await syncReminders(() => NOW);
  expect(mockDevice.replaceAll.mock.calls[0]![0].map((r) => r.cardId)).toEqual(['c2', 'c3']);
});

test('the phone took the permission back, or nobody is signed in: everything that waited is cancelled', async () => {
  keep({ on: true, asked: true });
  mockDevice.permission.mockResolvedValue('denied');
  await syncReminders(() => NOW);
  expect(mockDevice.cancelAll).toHaveBeenCalledTimes(1);
  expect(mockDevice.replaceAll).not.toHaveBeenCalled();
  expect(await reminderOn()).toBe(false);
  mockDevice.permission.mockResolvedValue('granted');
  setMe(null);
  await syncReminders(() => NOW);
  expect(mockDevice.cancelAll).toHaveBeenCalledTimes(2);
  expect(mockApi.fetchNotificationWords).not.toHaveBeenCalled();
});

test('no connection: it does not throw and keeps what waits', async () => {
  keep({ on: true, asked: true });
  mockApi.fetchNotificationWords.mockRejectedValue(new Error('offline'));
  await expect(syncReminders(() => NOW)).resolves.toBeUndefined();
  expect(mockDevice.cancelAll).not.toHaveBeenCalled();
  expect(mockDevice.replaceAll).not.toHaveBeenCalled();
});

// 2026-12-16: one start with no connection left nobody signed in, and that deleted every reminder that waited.
test('the app started with no connection: the reminders that wait are kept, also each time it comes back', async () => {
  keep({ on: true, asked: true });
  setMe(null, { unreached: true });
  mockApi.fetchNotificationWords.mockRejectedValue(new Error('offline'));
  await syncReminders(() => NOW);
  await syncReminders(() => NOW);
  expect(mockDevice.cancelAll).not.toHaveBeenCalled();
  expect(mockDevice.replaceAll).not.toHaveBeenCalled();
});

test('the connection is back after such a start: the reminders get the new words without a restart', async () => {
  keep({ on: true, asked: true });
  setMe(null, { unreached: true });
  await syncReminders(() => NOW);
  expect(mockDevice.replaceAll).toHaveBeenCalledTimes(1);
  expect(mockDevice.cancelAll).not.toHaveBeenCalled();
});

test('started with no connection and the reminder is off: nothing waits', async () => {
  setMe(null, { unreached: true });
  await syncReminders(() => NOW);
  expect(mockDevice.cancelAll).toHaveBeenCalledTimes(1);
});

test('a finished round is counted and kept, and the reminders are made again', async () => {
  keep({ on: true, asked: true });
  await noteRoundEnd(new Date(2026, 11, 9, 10));
  expect(getKept()).toMatchObject({ rounds: 1, firstDay: '2026-12-09', doneDay: '2026-12-09', on: true });
  expect(JSON.parse(mockStore.get(REMINDER_KEY)!)).toMatchObject({ rounds: 1, doneDay: '2026-12-09' });
  expect(mockDevice.replaceAll).toHaveBeenCalledTimes(1);
});

test('turning it on asks the system once; a yes keeps it on and schedules', async () => {
  mockDevice.permission.mockResolvedValueOnce('ask').mockResolvedValue('granted');
  expect(await turnOn()).toBe('on');
  expect(mockDevice.askPermission).toHaveBeenCalledTimes(1);
  expect(getKept()).toMatchObject({ on: true, asked: true });
  expect(mockDevice.replaceAll).toHaveBeenCalledTimes(1);
  expect(await reminderOn()).toBe(true);
});

test('the system said no: it stays off, and the system is not asked again; from then on it is "blocked"', async () => {
  mockDevice.permission.mockResolvedValueOnce('ask').mockResolvedValue('denied');
  mockDevice.askPermission.mockResolvedValue('denied');
  expect(await turnOn()).toBe('said_no');
  expect(getKept()).toMatchObject({ on: false, asked: true });
  expect(await turnOn()).toBe('blocked'); // only the phone's Settings can turn it on now
  expect(mockDevice.askPermission).toHaveBeenCalledTimes(1);
  expect(mockDevice.replaceAll).not.toHaveBeenCalled();
});

test('"Not now" is remembered and never uses the system’s question; turning off cancels', async () => {
  await notNow();
  expect(getKept()).toMatchObject({ asked: true, on: false });
  expect(mockDevice.askPermission).not.toHaveBeenCalled();
  keep({ on: true, asked: true });
  resetRemindersForTests();
  await turnOff();
  expect(getKept().on).toBe(false);
  expect(mockDevice.cancelAll).toHaveBeenCalled();
});

test('delete account: nothing waits, nothing is kept', async () => {
  keep({ on: true, asked: true, rounds: 4, firstDay: '2026-12-01', doneDay: '2026-12-09' });
  await loadKept();
  await forgetReminders();
  expect(mockDevice.cancelAll).toHaveBeenCalledTimes(1);
  expect(mockStore.has(REMINDER_KEY)).toBe(false);
  expect(getKept()).toEqual({ firstDay: null, rounds: 0, asked: false, on: false, doneDay: null });
});

test('while the app runs: a round that reaches its round card is counted once; a kept round card opened again is not', async () => {
  const stop = startReminders();
  await flush();
  expect(mockDevice.quietInApp).toHaveBeenCalledTimes(1);
  const card = { id: 'a', word: 'a' } as never;
  setRound([card]);
  setPhase('end', { kind: 'done' } as unknown as RoundEnd);
  await flush();
  expect(getKept().rounds).toBe(1);
  setPhase('kai');
  setPhase('end');
  await flush();
  expect(getKept().rounds).toBe(1); // back from Kai's message: the same round card
  setRound([card], 'today', 1, { phase: 'end', end: { kind: 'more' } as unknown as RoundEnd }); // read again from the phone
  await flush();
  expect(getKept().rounds).toBe(1);
  stop();
});

test('a tap on a reminder opens Review on that word, as a tap on the widget does', async () => {
  const stop = startReminders();
  const open = mockDevice.onOpened.mock.calls[0]![0];
  open('card-7');
  expect(tapped.take()).toBe('card-7');
  expect(router.navigate).toHaveBeenCalledWith('/(tabs)/review');
  stop();
});
