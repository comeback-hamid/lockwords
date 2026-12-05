import { api } from '@/auth/boot';
import { checkWidgets, getInstalled, setFakeInstalled } from '@/widgets/installed';

// The app asks iOS which Lockwords widgets are on the phone and tells the server once (openspec widget-added-check).
const mockInstalled = jest.fn(async (): Promise<{ lock: boolean; home: boolean } | null> => null);
jest.mock('expo', () => ({ requireOptionalNativeModule: () => ({ installed: () => mockInstalled() }) }));
jest.mock('@/auth/boot', () => ({ api: { widgetAdded: jest.fn(async () => {}) } }));
const mockGetMe = jest.fn((): { id: string } | null => ({ id: 'u1' }));
jest.mock('@/auth/me-store', () => ({ getMe: () => mockGetMe() }));
const mockStore = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));

const mockApi = jest.mocked(api);

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  mockGetMe.mockReturnValue({ id: 'u1' });
  setFakeInstalled(undefined);
});

test('a lock screen widget: the app knows it, and tells the server once with ["lock"]', async () => {
  mockInstalled.mockResolvedValue({ lock: true, home: false });
  expect(await checkWidgets()).toEqual({ lock: true, home: false });
  expect(getInstalled()).toEqual({ lock: true, home: false });
  expect(mockApi.widgetAdded).toHaveBeenCalledWith(['lock']);
  await checkWidgets();
  expect(mockApi.widgetAdded).toHaveBeenCalledTimes(1); // already told
});

test('both widgets: one call with both kinds', async () => {
  mockInstalled.mockResolvedValue({ lock: true, home: true });
  await checkWidgets();
  expect(mockApi.widgetAdded).toHaveBeenCalledWith(['lock', 'home']);
});

test('no widget: nothing is sent', async () => {
  mockInstalled.mockResolvedValue({ lock: false, home: false });
  expect(await checkWidgets()).toEqual({ lock: false, home: false });
  expect(mockApi.widgetAdded).not.toHaveBeenCalled();
});

test('a widget removed: the next check says so', async () => {
  mockInstalled.mockResolvedValue({ lock: false, home: true });
  await checkWidgets();
  mockInstalled.mockResolvedValue({ lock: false, home: false });
  expect(await checkWidgets()).toEqual({ lock: false, home: false });
  expect(getInstalled()).toEqual({ lock: false, home: false });
});

test('no answer from iOS: unknown, no error, nothing sent', async () => {
  mockInstalled.mockResolvedValue(null);
  expect(await checkWidgets()).toBeNull();
  mockInstalled.mockRejectedValue(new Error('no'));
  expect(await checkWidgets()).toBeNull();
  expect(getInstalled()).toBeNull();
  expect(mockApi.widgetAdded).not.toHaveBeenCalled();
});

test('the call fails: no error, and it is tried again next time', async () => {
  mockInstalled.mockResolvedValue({ lock: true, home: false });
  mockApi.widgetAdded.mockRejectedValueOnce(new Error('offline'));
  await expect(checkWidgets()).resolves.toEqual({ lock: true, home: false });
  await checkWidgets();
  expect(mockApi.widgetAdded).toHaveBeenCalledTimes(2);
  await checkWidgets();
  expect(mockApi.widgetAdded).toHaveBeenCalledTimes(2);
});

test('another learner on the same phone is told too', async () => {
  mockInstalled.mockResolvedValue({ lock: true, home: false });
  await checkWidgets();
  mockGetMe.mockReturnValue({ id: 'u2' });
  await checkWidgets();
  expect(mockApi.widgetAdded).toHaveBeenCalledTimes(2);
});

test('not signed in yet: the facts are kept, nothing is sent', async () => {
  mockGetMe.mockReturnValue(null);
  mockInstalled.mockResolvedValue({ lock: true, home: false });
  expect(await checkWidgets()).toEqual({ lock: true, home: false });
  expect(mockApi.widgetAdded).not.toHaveBeenCalled();
});

test('dev builds: a faked answer wins over iOS (Maestro cannot add a real widget)', async () => {
  mockInstalled.mockResolvedValue({ lock: false, home: false });
  setFakeInstalled({ lock: false, home: true });
  expect(await checkWidgets()).toEqual({ lock: false, home: true });
  expect(mockApi.widgetAdded).toHaveBeenCalledWith(['home']);
});
