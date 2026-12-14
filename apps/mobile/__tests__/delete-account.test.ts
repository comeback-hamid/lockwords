import { api } from '@/auth/boot';
import { getMe, setMe } from '@/auth/me-store';
import { SECURE_KEYS } from '@/auth/session-storage';
import { supabase } from '@/auth/supabase';
import { features } from '@/config/features';
import { getLanguage, setLanguage } from '@/i18n';
import { isOnboardingFinished, markOnboardingFinished } from '@/onboarding/finished';
import { getAnswers, setAnswers } from '@/onboarding/store';
import * as KeyStore from '@/platform/key-store';
import { deleteAccount } from '@/profile/delete-account';
import { clearWidget } from '@/widgets/sync';

// "Delete account" on the phone (docs/product.md 8): the server first, then everything the phone keeps, then a new guest.
const mockStore = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));
jest.mock('@/auth/boot', () => ({ api: { deleteMe: jest.fn(), fetchMe: jest.fn() } }));
jest.mock('@/auth/supabase', () => ({ supabase: { auth: { signOut: jest.fn(async () => ({ error: null })), getSession: jest.fn(), signInAnonymously: jest.fn() } } }));
jest.mock('@/widgets/sync', () => ({ clearWidget: jest.fn(async () => {}) }));

const mockApi = jest.mocked(api);
const auth = jest.mocked(supabase.auth);
const session = (token: string) => ({ data: { session: { access_token: token } }, error: null }) as never;

beforeEach(async () => {
  jest.clearAllMocks();
  mockStore.clear();
  for (const key of SECURE_KEYS) mockStore.set(key, '1');
  setMe({ id: 'old', isGuest: true, createdAt: '' });
  await markOnboardingFinished();
  setAnswers({ goalOther: 'my trip' });
  setLanguage('es');
  auth.getSession.mockResolvedValue({ data: { session: null }, error: null } as never);
  auth.signInAnonymously.mockResolvedValue(session('new-token'));
  mockApi.fetchMe.mockResolvedValue({ id: 'new', isGuest: true, createdAt: '' });
  mockApi.deleteMe.mockResolvedValue(undefined);
});
afterAll(() => setLanguage('en'));

// Log in works since 2026-12-14 (Hamid: "Yes, build it all"): the row is on.
test('the log in row is on', () => {
  expect(features.logIn).toBe(true);
});

test('delete: the server, then the session, the settings and the widget are cleared, and a new guest starts', async () => {
  await deleteAccount();
  expect(mockApi.deleteMe).toHaveBeenCalledTimes(1);
  expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(clearWidget).toHaveBeenCalledTimes(1);
  // Nothing of the old learner is left on the phone: no flag says "onboarding done", no language, no hint shown.
  for (const key of SECURE_KEYS) expect(mockStore.get(key) ?? null).toBeNull();
  expect(isOnboardingFinished()).toBe(false);
  expect(getAnswers().goalOther).toBe('');
  expect(getLanguage()).toBe('en');
  expect(auth.signInAnonymously).toHaveBeenCalledTimes(1);
  expect(getMe()).toEqual({ id: 'new', isGuest: true, createdAt: '' });
});

test('the server is asked before the phone forgets anything', async () => {
  mockApi.deleteMe.mockImplementation(async () => {
    expect(mockStore.get('lockwords.onboarded')).toBe('1');
    expect(auth.signOut).not.toHaveBeenCalled();
  });
  await deleteAccount();
});

test('the server could not delete: it throws and the phone keeps everything', async () => {
  mockApi.deleteMe.mockRejectedValue(new Error('down'));
  await expect(deleteAccount()).rejects.toThrow('down');
  expect(auth.signOut).not.toHaveBeenCalled();
  expect(clearWidget).not.toHaveBeenCalled();
  expect(mockStore.get('lockwords.onboarded')).toBe('1');
  expect(isOnboardingFinished()).toBe(true);
  expect(getMe()).toEqual({ id: 'old', isGuest: true, createdAt: '' });
});

test('no network for the new guest: the old one is still gone, and the app opens without a user', async () => {
  auth.signInAnonymously.mockRejectedValue(new Error('offline'));
  await deleteAccount();
  expect(getMe()).toBeNull();
  expect(isOnboardingFinished()).toBe(false);
  expect(KeyStore.deleteItemAsync).toHaveBeenCalledWith('lockwords.onboarded');
});
