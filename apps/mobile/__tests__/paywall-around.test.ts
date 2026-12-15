import * as Notifications from 'expo-notifications';

import { accessNow, forgetAccess, refreshAccess } from '@/access/access';
import { api } from '@/auth/boot';
import { setMe } from '@/auth/me-store';
import { askToSaveAfterPurchase } from '@/auth/save-ask';
import { SECURE_KEYS } from '@/auth/session-storage';
import { cancelAll, quietInApp, replaceAll } from '@/notifications/device';
import { forgetTrialReminder, hasTrialReminder, keepTrialReminder, planTrialReminder } from '@/notifications/trial';
import { createFakeStore } from '@/paywall/fake-store';
import { openPaywall } from '@/paywall/open';
import { movePro, startPurchases } from '@/paywall/start';
import { setStoreForTests } from '@/paywall/store';
import { firstRoundPaywall, tryPro } from '@/paywall/try-pro';

// paywall-v3, around the page: the trial reminder that survives the daily reminders, the link to our user id, the
// paywall after the first session, and what a purchase does next.
jest.mock('@/auth/boot', () => ({ api: { fetchAccess: jest.fn(), refreshAccess: jest.fn() } }));
jest.mock('@/paywall/open', () => ({ openPaywall: jest.fn() }));
jest.mock('@/auth/save-ask', () => ({ askToSaveAfterPurchase: jest.fn(async () => {}) }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k), clear: () => kept.clear() };
});
const keys = jest.requireMock<{ clear(): void }>('@/platform/key-store');
const phone = jest.mocked(Notifications);
const mockApi = jest.mocked(api);
const settle = () => new Promise((r) => setTimeout(r, 20));
const FREE = { plan: 'free', limited: true, limits: { practiceMinutesPerDay: 4, widget: true }, usedMinutesToday: 0, trialAvailable: true };
const TRIAL = { ...FREE, plan: 'trial', limited: false, limits: { practiceMinutesPerDay: null, widget: true }, trialAvailable: false };
const soon = () => new Date(Date.now() + 5 * 86_400_000);
const planned = () => phone.scheduleNotificationAsync.mock.calls.map(([n]) => n.content.title);

beforeEach(async () => {
  jest.clearAllMocks();
  keys.clear();
  setMe(null);
  await forgetAccess();
  phone.getPermissionsAsync.mockResolvedValue({ granted: true } as never);
  mockApi.fetchAccess.mockResolvedValue(FREE as never);
  mockApi.refreshAccess.mockResolvedValue(TRIAL as never);
});
afterEach(() => setStoreForTests(null));

describe('the trial reminder', () => {
  test('is planned once, and again each time the daily reminders clear everything', async () => {
    await keepTrialReminder({ title: 'ends soon', body: 'b', at: soon() });
    await replaceAll([]);
    await cancelAll();
    expect(planned()).toEqual(['ends soon', 'ends soon', 'ends soon']);
    expect(phone.scheduleNotificationAsync.mock.calls.every(([n]) => n.identifier === 'trial-ends')).toBe(true);
  });
  test('not without the permission, not when its time is over, not after it was forgotten', async () => {
    phone.getPermissionsAsync.mockResolvedValue({ granted: false } as never);
    await keepTrialReminder({ title: 'a', body: 'b', at: soon() });
    phone.getPermissionsAsync.mockResolvedValue({ granted: true } as never);
    await planTrialReminder(new Date(Date.now() + 6 * 86_400_000));
    await forgetTrialReminder();
    await planTrialReminder();
    expect(planned()).toEqual([]);
  });
  test('shows also while the app is open', async () => {
    quietInApp();
    const handler = phone.setNotificationHandler.mock.calls[0]![0]!;
    expect(await handler.handleNotification({ request: { content: { data: { kind: 'trial-ends' } } } } as never)).toMatchObject({ shouldShowBanner: true, shouldShowList: true });
  });
  test('cancelled in the App Store: it goes away', async () => {
    const store = createFakeStore();
    jest.spyOn(store, 'status').mockResolvedValue({ pro: true, trial: true, willRenew: false });
    setStoreForTests(store);
    await keepTrialReminder({ title: 'a', body: 'b', at: soon() });
    const stop = startPurchases();
    await settle();
    stop();
    expect(await hasTrialReminder()).toBe(false);
  });
  test('its key and the first paywall’s key go with a fresh install', () => {
    expect(SECURE_KEYS).toEqual(expect.arrayContaining(['lockwords.trialReminder', 'lockwords.firstPaywall']));
  });
});

test('the store knows our user id; another learner is linked and the plan is read again', async () => {
  const store = createFakeStore();
  setStoreForTests(store);
  setMe({ id: 'guest' } as never);
  const stop = startPurchases();
  expect(mockApi.fetchAccess).not.toHaveBeenCalled();
  setMe({ id: 'saved' } as never);
  setMe({ id: 'saved' } as never);
  await settle();
  stop();
  expect(store.linked).toEqual(['guest', 'saved']);
  expect(mockApi.fetchAccess).toHaveBeenCalledTimes(1);
  await movePro('saved');
  expect(store.moved).toBe(1);
});

describe('after the first session', () => {
  beforeEach(() => jest.mocked(openPaywall).mockResolvedValue('closed'));
  test('only a learner the server limits, only where something can be sold, and once', async () => {
    setStoreForTests(createFakeStore());
    expect(await firstRoundPaywall()).toBe(false); // the plan was never read: not limited
    await refreshAccess();
    setStoreForTests(null);
    await firstRoundPaywall();
    expect(openPaywall).not.toHaveBeenCalled();
    setStoreForTests(createFakeStore());
    await firstRoundPaywall();
    await firstRoundPaywall();
    expect(jest.mocked(openPaywall).mock.calls).toEqual([[{ from: 'first_round' }]]);
  });
  test('bought there: no limits, and the log in ask is left to the caller', async () => {
    setStoreForTests(createFakeStore());
    await refreshAccess();
    jest.mocked(openPaywall).mockResolvedValue('purchased');
    expect(await firstRoundPaywall()).toBe(true);
    expect(accessNow()).toMatchObject({ plan: 'trial', limited: false });
    expect(askToSaveAfterPurchase).not.toHaveBeenCalled();
  });
});

test('Try Pro: after a purchase the server reads the store and a guest is asked to log in; after a restore no ask', async () => {
  jest.mocked(openPaywall).mockResolvedValue('purchased');
  expect(await tryPro('minutes_used')).toBe(true);
  expect(mockApi.refreshAccess).toHaveBeenCalledWith('ios');
  expect(askToSaveAfterPurchase).toHaveBeenCalledTimes(1);
  jest.mocked(openPaywall).mockResolvedValue('restored');
  expect(await tryPro('minutes_used')).toBe(true);
  jest.mocked(openPaywall).mockResolvedValue('closed');
  expect(await tryPro('minutes_used')).toBe(false);
  expect(askToSaveAfterPurchase).toHaveBeenCalledTimes(1);
});
