import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { askPermission, cancelAll, onOpened, permission, quietInApp, replaceAll } from '@/notifications/device';
import * as web from '@/notifications/device.web';

// What the app hands to the phone's notification system (expo-notifications; a stand-in here, jest.setup.tsx).
const mock = jest.mocked(Notifications);
const status = (over: object) => ({ granted: false, canAskAgain: true, status: 'undetermined', ios: { status: 0 }, ...over }) as never;
const os = (name: 'ios' | 'android') => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => name });

beforeEach(() => jest.clearAllMocks());
afterAll(() => os('ios'));

test('the permission in three words', async () => {
  mock.getPermissionsAsync.mockResolvedValueOnce(status({}));
  expect(await permission()).toBe('ask');
  mock.getPermissionsAsync.mockResolvedValueOnce(status({ granted: true, ios: { status: 2 } }));
  expect(await permission()).toBe('granted');
  mock.getPermissionsAsync.mockResolvedValueOnce(status({ ios: { status: 3 } })); // quiet delivery on iOS still shows
  expect(await permission()).toBe('granted');
  mock.getPermissionsAsync.mockResolvedValueOnce(status({ canAskAgain: false, ios: { status: 1 } }));
  expect(await permission()).toBe('denied');
  mock.getPermissionsAsync.mockResolvedValueOnce(status({ canAskAgain: false, ios: undefined })); // Android after a no
  expect(await permission()).toBe('denied');
});

test('local only: scheduling replaces everything, a date for each, with the word’s link; no push token', async () => {
  const at = new Date(2026, 11, 9, 19);
  await replaceAll([{ title: 'Do you remember this word?', body: 'reliable', at, cardId: 'c 1' }]);
  expect(mock.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
  expect(mock.scheduleNotificationAsync).toHaveBeenCalledWith({
    content: { title: 'Do you remember this word?', body: 'reliable', data: { kind: 'remember-word', cardId: 'c 1', url: 'lockwords://review?first=c%201' } },
    trigger: { type: 'date', date: at, channelId: 'daily-word' },
  });
  expect(Object.keys(mock)).not.toContain('getExpoPushTokenAsync');
  await cancelAll();
  expect(mock.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(2);
});

test('Android: the channel is made before the system is asked (Android 13 shows no question without one)', async () => {
  os('android');
  const order: string[] = [];
  mock.setNotificationChannelAsync.mockImplementationOnce(async () => (order.push('channel'), null));
  mock.requestPermissionsAsync.mockImplementationOnce(async () => (order.push('ask'), status({ granted: true })));
  expect(await askPermission()).toBe('granted');
  expect(order).toEqual(['channel', 'ask']);
  expect(mock.setNotificationChannelAsync).toHaveBeenCalledWith('daily-word', expect.objectContaining({ name: 'Daily word' }));
  os('ios');
  await askPermission();
  expect(mock.setNotificationChannelAsync).toHaveBeenCalledTimes(1); // iOS has no channels
});

test('a reminder that comes while the app is open is not shown', async () => {
  quietInApp();
  const handler = mock.setNotificationHandler.mock.calls[0]![0]!;
  expect(await handler.handleNotification({} as never)).toEqual({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false });
});

test('a tap gives the word’s id: the tap that opened the app (read once) and later taps; other notifications are not ours', () => {
  const response = (data: object) => ({ notification: { request: { content: { data } } } }) as never;
  mock.getLastNotificationResponse.mockReturnValueOnce(response({ kind: 'remember-word', cardId: 'c1' }));
  const open = jest.fn();
  const stop = onOpened(open);
  expect(open).toHaveBeenCalledWith('c1');
  expect(mock.clearLastNotificationResponse).toHaveBeenCalledTimes(1);
  const listener = mock.addNotificationResponseReceivedListener.mock.calls[0]![0];
  listener(response({ kind: 'remember-word', cardId: 'c2' }));
  listener(response({ cardId: 'c3' }));
  listener(response({}));
  expect(open.mock.calls).toEqual([['c1'], ['c2']]);
  stop();
});

test('the browser: every call does nothing', async () => {
  expect(web.supported).toBe(false);
  expect(await web.permission()).toBe('denied');
  expect(await web.askPermission()).toBe('denied');
  await web.replaceAll([]);
  await web.cancelAll();
  web.quietInApp();
  web.onOpened(() => {})();
});
