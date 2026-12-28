import { loginWithProvider, verifyEmailCode, type LoginAuth, type LoginDeps } from '@/auth/login';

// 2026-12-28, the first Android test purchase: a second log in page was open after the first log in. The same Google
// login again looked like "another account", and the app removed the "old guest": the learner's own account, with the
// progress and the login. Rule: the app removes only a guest, and only when the phone is now another learner.
const taken = async () => ({ error: { code: 'identity_already_exists', message: 'taken' } });
const fine = async () => ({ error: null });

function setup(before: { id: string; isGuest: boolean } | null, after: { id: string; isGuest: boolean } | null) {
  let who = before;
  const enter = async () => {
    who = after;
    return { error: null };
  };
  const auth: LoginAuth = { linkIdentity: jest.fn(taken), signInWithIdToken: jest.fn(enter), updateUser: jest.fn(fine), signInWithOtp: jest.fn(fine), verifyOtp: jest.fn(enter) };
  const d: LoginDeps = {
    auth,
    guestToken: jest.fn(async () => 'token'),
    learner: jest.fn(async () => who),
    hasPlan: jest.fn(async () => true),
    confirmSwitch: jest.fn(async () => true),
    dropGuest: jest.fn(async () => {}),
    done: jest.fn(async () => {}),
  };
  return d;
}
const cred = async () => ({ token: 'id-token' });

test('the same login a second time: nothing is removed, the phone keeps everything', async () => {
  const d = setup({ id: 'a', isGuest: false }, { id: 'a', isGuest: false });
  expect(await loginWithProvider('google', cred, d)).toEqual({ ok: true, kind: 'linked' });
  expect(d.dropGuest).not.toHaveBeenCalled();
  expect(d.done).toHaveBeenCalledWith('linked');
});

test('the same account, and the phone still thinks it is a guest: nothing is removed', async () => {
  const d = setup({ id: 'a', isGuest: true }, { id: 'a', isGuest: false });
  expect(await loginWithProvider('google', cred, d)).toEqual({ ok: true, kind: 'linked' });
  expect(d.dropGuest).not.toHaveBeenCalled();
});

test('a saved account that switches to another account is not a guest: it is never removed', async () => {
  const d = setup({ id: 'a', isGuest: false }, { id: 'b', isGuest: false });
  expect(await loginWithProvider('google', cred, d)).toEqual({ ok: true, kind: 'switched' });
  expect(d.dropGuest).not.toHaveBeenCalled();
});

test('we cannot tell who the phone is now: nothing is removed', async () => {
  const d = setup({ id: 'a', isGuest: true }, null);
  expect(await loginWithProvider('google', cred, d)).toEqual({ ok: true, kind: 'switched' });
  expect(d.dropGuest).not.toHaveBeenCalled();
});

test('a real guest that becomes another account is still removed', async () => {
  const d = setup({ id: 'guest', isGuest: true }, { id: 'b', isGuest: false });
  expect(await loginWithProvider('google', cred, d)).toEqual({ ok: true, kind: 'switched' });
  expect(d.dropGuest).toHaveBeenCalledWith('token');
});

test('an email code for the same account: nothing is removed', async () => {
  const d = setup({ id: 'a', isGuest: false }, { id: 'a', isGuest: false });
  expect(await verifyEmailCode('a@b.co', '123456', 'signin', d)).toEqual({ ok: true, kind: 'linked' });
  expect(d.dropGuest).not.toHaveBeenCalled();
});
