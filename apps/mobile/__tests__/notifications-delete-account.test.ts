import { api } from '@/auth/boot';
import { supabase } from '@/auth/supabase';
import { forgetReminders } from '@/notifications/sync';
import { deleteAccount } from '@/profile/delete-account';

// Delete account also ends the daily word reminder (feedback item 121): nothing waits for a learner who is gone.
const mockStore = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));
jest.mock('@/auth/boot', () => ({ api: { deleteMe: jest.fn(), fetchMe: jest.fn() } }));
jest.mock('@/auth/supabase', () => ({ supabase: { auth: { signOut: jest.fn(async () => ({ error: null })), getSession: jest.fn(), signInAnonymously: jest.fn() } } }));
jest.mock('@/widgets/sync', () => ({ clearWidget: jest.fn(async () => {}) }));
jest.mock('@/notifications/sync', () => ({ forgetReminders: jest.fn(async () => {}) }));

const mockApi = jest.mocked(api);
const auth = jest.mocked(supabase.auth);

beforeEach(() => {
  jest.clearAllMocks();
  auth.getSession.mockResolvedValue({ data: { session: null }, error: null } as never);
  auth.signInAnonymously.mockResolvedValue({ data: { session: { access_token: 'new' } }, error: null } as never);
  mockApi.fetchMe.mockResolvedValue({ id: 'new', isGuest: true, createdAt: '' });
});

test('delete: the waiting reminders are cancelled and what the phone kept about them is forgotten', async () => {
  mockApi.deleteMe.mockResolvedValue(undefined);
  await deleteAccount();
  expect(forgetReminders).toHaveBeenCalledTimes(1);
});

test('the server could not delete: the reminders stay', async () => {
  mockApi.deleteMe.mockRejectedValue(new Error('down'));
  await expect(deleteAccount()).rejects.toThrow('down');
  expect(forgetReminders).not.toHaveBeenCalled();
});
