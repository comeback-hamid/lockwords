import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ProfileView } from '@/api/client';
import ProfileScreen from '@/app/profile';
import { api } from '@/auth/boot';
import { setMe } from '@/auth/me-store';
import * as device from '@/notifications/device';
import { ReminderAsk } from '@/notifications/reminder-ask';
import { localDay } from '@/notifications/rules';
import { getKept, loadKept, REMINDER_KEY, resetRemindersForTests } from '@/notifications/sync';
import { setPhase, setRound, type RoundEnd } from '@/review/round-store';

// Our own ask before the system's question, and the Profile switch (feedback item 121).
const mockStore = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => effect(), [effect]);
  },
}));
jest.mock('@/auth/boot', () => ({ api: { fetchNotificationWords: jest.fn(), fetchProfile: jest.fn(), fetchMemory: jest.fn(), fetchKaiChat: jest.fn() } }));
jest.mock('@/notifications/device', () => ({
  supported: true,
  permission: jest.fn(async () => 'ask'),
  askPermission: jest.fn(async () => 'granted'),
  cancelAll: jest.fn(async () => {}),
  replaceAll: jest.fn(async () => {}),
  quietInApp: jest.fn(),
  onOpened: jest.fn(() => () => {}),
}));
const mockTell = jest.fn();
jest.mock('@/platform/dialog', () => ({ tell: (...args: unknown[]) => mockTell(...args), confirmAction: jest.fn() }));
jest.mock('@/profile/delete-account', () => ({ deleteAccount: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const mockDevice = jest.mocked(device);
const today = localDay(new Date());
const keep = (kept: object) => mockStore.set(REMINDER_KEY, JSON.stringify(kept));
const twoRounds = { firstDay: today, rounds: 2, doneDay: today, asked: false, on: false };
const end = (over: object = {}) => ({ kind: 'done', ...over }) as unknown as RoundEnd;
// b20 (2B): the ask shows over the practice more page after a goal (it was the round card). The Day 1 card is the first
// goal's end card.
const onRoundCard = (over: { dayOne?: boolean } = {}) => {
  setRound([{ id: 'a', word: 'a' } as never]);
  if (over.dayOne) setPhase('end', end(over));
  else setPhase('more', null);
};
// The ask waits a moment (the round card and its confetti come first).
const afterWait = async () => {
  await act(async () => {
    await loadKept();
  });
  await act(async () => void jest.advanceTimersByTime(1600));
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockStore.clear();
  resetRemindersForTests();
  setMe({ id: 'me', isGuest: true, createdAt: '' });
  setRound([]);
  mockDevice.permission.mockResolvedValue('ask');
  mockDevice.askPermission.mockResolvedValue('granted');
  mockApi.fetchNotificationWords.mockResolvedValue({ language: 'target', words: [] });
});
afterEach(() => jest.useRealTimers());

describe('our own ask on the round card', () => {
  test('after the 2nd finished round: Kai’s line and two buttons, a moment after the round card', async () => {
    keep(twoRounds);
    onRoundCard();
    await render(<ReminderAsk />);
    await act(async () => {
      await loadKept();
    });
    expect(screen.queryByTestId('reminder-ask')).toBeNull(); // not at once
    await afterWait();
    expect(screen.getByText('Can I send you one word a day, so you don’t forget it?')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Yes, remind me' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Not now' })).toBeOnTheScreen();
    expect(mockDevice.askPermission).not.toHaveBeenCalled(); // the system's question waits for a yes
  });

  test('never after the very first round, never on the Day 1 card, never while a round is walked', async () => {
    keep({ ...twoRounds, rounds: 1 });
    onRoundCard();
    await render(<ReminderAsk />);
    await afterWait();
    expect(screen.queryByTestId('reminder-ask')).toBeNull();
  });
  test('not on the Day 1 card', async () => {
    keep(twoRounds);
    onRoundCard({ dayOne: true });
    await render(<ReminderAsk />);
    await afterWait();
    expect(screen.queryByTestId('reminder-ask')).toBeNull();
  });
  test('not while a round is walked', async () => {
    keep(twoRounds);
    setRound([{ id: 'a', word: 'a' } as never]);
    await render(<ReminderAsk />);
    await afterWait();
    expect(screen.queryByTestId('reminder-ask')).toBeNull();
  });

  test('"Not now": it closes, the system is never asked, and it does not come back', async () => {
    keep(twoRounds);
    onRoundCard();
    await render(<ReminderAsk />);
    await afterWait();
    await act(async () => void fireEvent.press(screen.getByRole('button', { name: 'Not now' })));
    await waitFor(() => expect(screen.queryByTestId('reminder-ask')).toBeNull());
    expect(mockDevice.askPermission).not.toHaveBeenCalled();
    expect(getKept()).toMatchObject({ asked: true, on: false });
    expect(JSON.parse(mockStore.get(REMINDER_KEY)!)).toMatchObject({ asked: true });
  });

  test('"Yes, remind me": our card closes, the system asks, and a yes there turns the reminder on', async () => {
    keep(twoRounds);
    onRoundCard();
    await render(<ReminderAsk />);
    await afterWait();
    mockDevice.permission.mockResolvedValueOnce('ask').mockResolvedValue('granted');
    await act(async () => void fireEvent.press(screen.getByRole('button', { name: 'Yes, remind me' })));
    await waitFor(() => expect(getKept().on).toBe(true));
    expect(mockDevice.askPermission).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('reminder-ask')).toBeNull();
    expect(mockTell).not.toHaveBeenCalled();
  });

  test('a no to the system’s question: off, and no second pop-up from us', async () => {
    keep(twoRounds);
    onRoundCard();
    await render(<ReminderAsk />);
    await afterWait();
    mockDevice.askPermission.mockResolvedValue('denied');
    await act(async () => void fireEvent.press(screen.getByRole('button', { name: 'Yes, remind me' })));
    await waitFor(() => expect(mockDevice.askPermission).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(getKept()).toMatchObject({ asked: true, on: false });
    expect(mockTell).not.toHaveBeenCalled();
  });
});

describe('Profile: the row "Daily word reminder"', () => {
  const maya = { learningLanguage: 'en', nativeLanguage: 'es', learningName: 'English', nativeName: 'Spanish', level: 'intermediate', cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, appLanguage: null, name: 'Maya' } as unknown as ProfileView;
  const shown = async () => {
    mockApi.fetchProfile.mockResolvedValue(maya);
    mockApi.fetchMemory.mockRejectedValue(new Error('none'));
    mockApi.fetchKaiChat.mockRejectedValue(new Error('none'));
    await render(<ProfileScreen />);
    await waitFor(() => expect(screen.getByRole('header', { name: 'Profile' })).toBeOnTheScreen());
    await act(async () => {});
  };
  const row = () => screen.getByRole('switch', { name: /Daily word reminder/ });
  beforeEach(() => jest.useRealTimers());

  test('off at first; a tap asks the system, and a yes turns it on', async () => {
    await shown();
    await waitFor(() => expect(row().props.accessibilityState.checked).toBe(false));
    mockDevice.permission.mockResolvedValueOnce('ask').mockResolvedValue('granted');
    await act(async () => void fireEvent.press(row()));
    await waitFor(() => expect(row().props.accessibilityState.checked).toBe(true));
    expect(mockDevice.askPermission).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Daily word reminder, On')).toBeOnTheScreen();
  });

  test('on, then a tap: off, and everything that waited is cancelled', async () => {
    keep({ ...twoRounds, asked: true, on: true });
    mockDevice.permission.mockResolvedValue('granted');
    await shown();
    await waitFor(() => expect(row().props.accessibilityState.checked).toBe(true));
    await act(async () => void fireEvent.press(row()));
    await waitFor(() => expect(row().props.accessibilityState.checked).toBe(false));
    expect(mockDevice.cancelAll).toHaveBeenCalled();
    expect(getKept().on).toBe(false);
  });

  test('the phone blocks notifications: it stays off and we say where to turn them on', async () => {
    mockDevice.permission.mockResolvedValue('denied');
    await shown();
    await waitFor(() => expect(row().props.accessibilityState.checked).toBe(false));
    await act(async () => void fireEvent.press(row()));
    await waitFor(() => expect(mockTell).toHaveBeenCalledWith('Notifications are off', 'Turn on notifications for Lockwords in your phone’s Settings. Then switch this on again.'));
    expect(mockDevice.askPermission).not.toHaveBeenCalled();
    expect(row().props.accessibilityState.checked).toBe(false);
  });

  test('the phone took the permission back in Settings: the row says Off', async () => {
    keep({ ...twoRounds, asked: true, on: true });
    mockDevice.permission.mockResolvedValue('denied');
    await shown();
    await waitFor(() => expect(row().props.accessibilityState.checked).toBe(false));
  });
});
