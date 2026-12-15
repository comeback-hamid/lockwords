import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';

import { setClient } from '@/analytics';
import PaywallScreen from '@/app/paywall';
import { api } from '@/auth/boot';
import * as device from '@/notifications/device';
import { keepTrialReminder } from '@/notifications/trial';
import { createFakeStore, FAKE_OFFER } from '@/paywall/fake-store';
import { openPaywall } from '@/paywall/open';
import { setStoreForTests } from '@/paywall/store';
import { pickWords } from '@/paywall/use-words';
import { setLanguage } from '@/i18n';
import { getRound } from '@/review/round-store';

// paywall-v3 (Hamid, 2026-12-14 "Yes, final" and 2026-12-15 "yes, paywall should be real now"): the two pages, the
// words, the store's price, and every way a purchase can end. The store is the pretend one (src/paywall/fake-store.ts).
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
let mockFrom = 'minutes_used';
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockRouter.push(...a) }, useRouter: () => mockRouter, useLocalSearchParams: () => ({ from: mockFrom }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/auth/boot', () => ({ api: { fetchHardWords: jest.fn() } }));
jest.mock('@/review/round-store', () => ({ getRound: jest.fn(() => ({ cards: [] })) }));
jest.mock('@/notifications/device', () => ({ permission: jest.fn(async () => 'granted'), askPermission: jest.fn(async () => 'granted') }));
jest.mock('@/notifications/trial', () => ({ keepTrialReminder: jest.fn(async () => {}) }));

const mockApi = jest.mocked(api);
const events: [string, unknown][] = [];
const names = () => events.map(([e]) => e);
let alert: jest.SpyInstance;
const button = (name: string) => screen.getByRole('button', { name });
async function show(store = createFakeStore()) {
  setStoreForTests(store);
  await render(<PaywallScreen />);
  await act(async () => {});
}
const toStep2 = async () => void (await fireEvent.press(button('Continue')));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: new Date(2026, 11, 15, 14, 30), doNotFake: ['setImmediate', 'queueMicrotask', 'nextTick'] });
  mockFrom = 'minutes_used';
  events.length = 0;
  setClient({ capture: (e: string, p?: unknown) => void events.push([e, p ?? {}]), identify: () => {}, reset: () => {} });
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockApi.fetchHardWords.mockResolvedValue([{ word: 'reluctant', translation: 'reacio' }, { word: 'postpone', translation: 'aplazar' }, { word: 'third', translation: 'tercero' }] as never);
});
afterEach(() => {
  jest.useRealTimers();
  setStoreForTests(null);
  setClient(null);
  setLanguage('en');
  alert.mockRestore();
});

describe('step 1', () => {
  test('the approved words, the store’s price and the learner’s two hardest words', async () => {
    await show();
    expect(screen.getByRole('header', { name: 'Let’s make these words stick' })).toBeOnTheScreen();
    for (const line of ['Review words on your lock screen', 'A plan designed just for you', 'Learn words you’ll really use', 'Review right before you forget', '7 days free, then $49.99 a year', 'Tuesday, December 15']) expect(screen.getByText(line)).toBeOnTheScreen();
    for (const word of ['reluctant', 'reacio', 'postpone', 'aplazar']) expect(screen.getByText(word)).toBeOnTheScreen();
    expect(screen.queryByText('third')).toBeNull();
    expect(button('Continue')).toBeEnabled();
    expect(events).toEqual([['paywall_shown', { from: 'minutes_used' }], ['paywall_step_shown', { step: 1, from: 'minutes_used' }]]);
  });
  test('the three learners', async () => {
    await show();
    for (const who of ['Mina · Taiwan 🇹🇼 · Learning English', 'Lucas · Brazil 🇧🇷 · Learning English', 'Sofia · Spain 🇪🇸 · Learning German']) expect(screen.getByText(who)).toBeOnTheScreen();
  });
  test('fewer than two hard words: the first two of the round', async () => {
    const round = [{ word: 'a', translation: '1' }, { word: 'b', translation: '2' }, { word: 'c', translation: '3' }];
    expect(pickWords([{ word: 'x', translation: '9' }], round).map((w) => w.word)).toEqual(['a', 'b']);
    expect(pickWords([{ word: 'x', translation: '9' }], []).map((w) => w.word)).toEqual(['x']);
    mockApi.fetchHardWords.mockRejectedValue(new Error('down'));
    jest.mocked(getRound).mockReturnValueOnce({ cards: round } as never);
    await show();
    expect(screen.getByText('a')).toBeOnTheScreen();
    expect(screen.getByText('b')).toBeOnTheScreen();
  });
  test('the X keeps the free plan', async () => {
    await show();
    const answer = openPaywall({ from: 'minutes_used' });
    await fireEvent.press(button('Close'));
    expect(await answer).toBe('closed');
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(events).toContainEqual(['paywall_closed', { from: 'minutes_used', step: 1 }]);
  });
  test('the price and the button are outside the part that scrolls', async () => {
    await show();
    const bottom = within(screen.getByTestId('paywall-bottom'));
    expect(bottom.getByText('7 days free, then $49.99 a year')).toBeOnTheScreen();
    expect(bottom.getByRole('button', { name: 'Continue' })).toBeOnTheScreen();
    expect(within(screen.getByTestId('paywall-scroll')).queryByRole('button', { name: 'Continue' })).toBeNull();
  });
  test('Terms and Privacy open the site', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    await show();
    await fireEvent.press(screen.getByRole('link', { name: 'Terms' }));
    await fireEvent.press(screen.getByRole('link', { name: 'Privacy' }));
    expect(open.mock.calls.map(([u]) => u)).toEqual(['https://lockwords.io/terms/', 'https://lockwords.io/privacy/']);
  });
  test('offline: no price, no buy button; Try again loads it', async () => {
    const store = createFakeStore();
    const offer = jest.spyOn(store, 'offer').mockRejectedValueOnce(new Error('offline'));
    await show(store);
    expect(screen.getByText(/The price did not load\./)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    await fireEvent.press(button('Try again'));
    await act(async () => {});
    expect(offer).toHaveBeenCalledTimes(2);
    expect(screen.getByText('7 days free, then $49.99 a year')).toBeOnTheScreen();
  });
  test('the free week was used: nothing says free, and the button buys', async () => {
    await show(createFakeStore({ offer: { ...FAKE_OFFER, price: '€54,99', trialDays: null } }));
    expect(screen.getByText('€54,99 a year')).toBeOnTheScreen();
    expect(screen.queryByText(/free|trial/i)).toBeNull();
    await fireEvent.press(button('Get Lockwords Pro'));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(events).toContainEqual(['purchase_done', { product: 'lockwords_pro_yearly', price: 49.99, currency: 'USD', from: 'minutes_used' }]);
    expect(names()).not.toContain('trial_started');
    expect(keepTrialReminder).not.toHaveBeenCalled();
  });
});

describe('step 2', () => {
  test('the approved words, the real dates and the store’s prices', async () => {
    await show();
    await toStep2();
    expect(screen.getByRole('header', { name: 'We’ll remind you before your trial ends' })).toBeOnTheScreen();
    for (const line of ['Today', 'Everything opens. Practice as much as you like.', 'Dec 20 · day 5', 'We’ll remind you. No surprises.', 'Dec 22 · day 7', 'Your year starts: $49.99. Cancel any time before, in one tap.', 'No payment now', '7 days free, then $49.99 a year ($0.96 a week)']) expect(screen.getByText(line)).toBeOnTheScreen();
    expect(button('Start my free week')).toBeEnabled();
    expect(names()).toEqual(['paywall_shown', 'paywall_step_shown', 'paywall_continue_tapped', 'paywall_step_shown']);
  });
  test('back, and the switch stays off when step 2 shows again', async () => {
    await show();
    await toStep2();
    expect(screen.getByRole('switch').props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByRole('switch', { name: 'Remind me before it ends' }));
    await fireEvent.press(button('Back'));
    expect(screen.getByRole('header', { name: 'Let’s make these words stick' })).toBeOnTheScreen();
    await toStep2();
    expect(screen.getByRole('switch').props.accessibilityState.checked).toBe(false);
    expect(events).toContainEqual(['paywall_reminder_set', { on: false }]);
    await fireEvent.press(button('Start my free week'));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(keepTrialReminder).not.toHaveBeenCalled();
  });
  test('the free week starts: the reminder is planned on day 5, and the answer is purchased', async () => {
    await show();
    const answer = openPaywall({ from: 'minutes_used' });
    await toStep2();
    await fireEvent.press(button('Start my free week'));
    expect(await answer).toBe('purchased');
    expect(events).toContainEqual(['trial_started', { product: 'lockwords_pro_yearly', price: 49.99, currency: 'USD', from: 'minutes_used' }]);
    expect(keepTrialReminder).toHaveBeenCalledWith({ title: 'Your free trial ends soon', body: 'On Dec 22 your year starts: $49.99. Cancel any time before.', at: new Date(2026, 11, 20, 10) });
    expect(names()).not.toContain('paywall_closed');
  });
  test('notifications are not allowed: the learner is told, and the trial still starts', async () => {
    jest.mocked(device.permission).mockResolvedValueOnce('ask');
    jest.mocked(device.askPermission).mockResolvedValueOnce('denied');
    await show();
    await toStep2();
    await fireEvent.press(button('Start my free week'));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(alert.mock.calls[0]![0]).toBe('Notifications are off');
  });
  test('another length of trial: its own days, and no "week"', async () => {
    await show(createFakeStore({ offer: { ...FAKE_OFFER, trialDays: 14 } }));
    await toStep2();
    expect(screen.getByText('Dec 27 · day 12')).toBeOnTheScreen();
    expect(screen.getByText('Dec 29 · day 14')).toBeOnTheScreen();
    expect(button('Start my free trial')).toBeOnTheScreen();
  });
});

test('Persian: Hamid’s own lines, and the price stays in one piece inside the right-to-left text', async () => {
  setLanguage('fa');
  await show();
  expect(screen.getByText('بیا کاری کنیم این کلمه‌ها یادت بمونن')).toBeOnTheScreen();
  expect(screen.getByText('7 روز رایگان، بعدش سالی \u2068$49.99\u2069')).toBeOnTheScreen();
  await fireEvent.press(button('ادامه'));
  expect(button('هفته‌ی رایگانم رو شروع کنم')).toBeOnTheScreen();
});

describe('the other ends of a purchase', () => {
  const buyWith = async (buy: never) => {
    await show(createFakeStore({ buy }));
    await toStep2();
    await fireEvent.press(button('Start my free week'));
    await act(async () => {});
  };
  test('cancelled: the page stays, with no message', async () => {
    await buyWith({ kind: 'cancelled' } as never);
    expect(alert).not.toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(events.at(-1)).toEqual(['purchase_cancelled', { product: 'lockwords_pro_yearly' }]);
    expect(button('Start my free week')).toBeEnabled();
  });
  test.each([
    ['offline', 'No connection'],
    ['not_allowed', 'Purchases are off on this phone'],
    ['store', 'The purchase did not go through'],
  ])('failed (%s): says so and stays', async (reason, title) => {
    await buyWith({ kind: 'failed', reason } as never);
    expect(alert.mock.calls[0]![0]).toBe(title);
    expect(events.at(-1)).toEqual(['purchase_failed', { product: 'lockwords_pro_yearly', reason }]);
    expect(mockRouter.back).not.toHaveBeenCalled();
  });
  test('waiting for a parent: not bought yet', async () => {
    await buyWith({ kind: 'waiting' } as never);
    expect(alert.mock.calls[0]![0]).toBe('Waiting for approval');
    expect(names()).not.toContain('trial_started');
  });
  test('restore: found, and nothing found', async () => {
    await show(createFakeStore({ restore: { kind: 'nothing' } }));
    await fireEvent.press(button('Restore'));
    await act(async () => {});
    expect(alert.mock.calls[0]![0]).toBe('No purchase found');
    setStoreForTests(createFakeStore({ restore: { kind: 'restored' } }));
    const answer = openPaywall({ from: 'minutes_used' });
    await fireEvent.press(button('Restore'));
    expect(await answer).toBe('restored');
    expect(events.filter(([e]) => e === 'purchase_restored').map(([, p]) => p)).toEqual([{ found: false }, { found: true }]);
  });
});

describe('no store (Android, the web, no key yet)', () => {
  test('Try Pro shows "coming soon", never a page that cannot sell', async () => {
    setStoreForTests(null);
    void openPaywall({ from: 'done_link' });
    expect(alert.mock.calls[0]![0]).toBe('Lockwords Pro is coming soon');
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
  test('a link to the page goes to the start', async () => {
    setStoreForTests(null);
    await render(<PaywallScreen />);
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
    expect(names()).toEqual([]);
  });
});
