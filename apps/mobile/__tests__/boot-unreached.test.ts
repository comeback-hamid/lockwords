import { bootSession } from '@/auth/boot';
import { getMe, isNobody, setMe } from '@/auth/me-store';
import { startSession } from '@/auth/start-session';

// A start that could not reach the server is not "nobody is signed in": the daily word reminders stay (notifications/sync.ts).
jest.mock('@/auth/start-session', () => ({ startSession: jest.fn() }));
jest.mock('@/auth/supabase', () => ({ supabase: { auth: {} } }));
const mockStart = jest.mocked(startSession);
const me = { id: 'me', isGuest: true, createdAt: '' };

test('the server could not be reached at the start: we do not know who it is, which is not nobody', async () => {
  mockStart.mockResolvedValue(null);
  await bootSession();
  expect(getMe()).toBeNull();
  expect(isNobody()).toBe(false);
});

test('a learner, then Delete account: nobody', async () => {
  mockStart.mockResolvedValue(me);
  await bootSession();
  expect(getMe()).toEqual(me);
  expect(isNobody()).toBe(false);
  setMe(null);
  expect(isNobody()).toBe(true);
});
