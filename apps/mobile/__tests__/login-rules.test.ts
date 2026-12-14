import { loginWithProvider, sendEmailCode, verifyEmailCode, type LoginAuth, type LoginDeps } from '@/auth/login';

// Log in (openspec login-apple-google-email): link the login to the guest this phone already is; a login that belongs
// to another account switches to that account (asked first when this phone has a plan) and drops the empty guest.
const ok = { error: null };
const err = (code: string) => ({ error: { code, message: code } });

function setup(over: Partial<LoginAuth> = {}, deps: Partial<LoginDeps> = {}) {
  const calls: string[] = [];
  const auth: LoginAuth = {
    linkIdentity: jest.fn(async (c) => (calls.push(`link ${c.provider}`), ok)),
    signInWithIdToken: jest.fn(async (c) => (calls.push(`signin ${c.provider}`), ok)),
    updateUser: jest.fn(async () => (calls.push('updateUser'), ok)),
    signInWithOtp: jest.fn(async () => (calls.push('otp'), ok)),
    verifyOtp: jest.fn(async (a) => (calls.push(`verify ${a.type}`), ok)),
    ...over,
  };
  const d: LoginDeps = {
    auth,
    guestToken: jest.fn(async () => 'guest-token'),
    hasPlan: jest.fn(async () => false),
    confirmSwitch: jest.fn(async () => true),
    dropGuest: jest.fn(async (t) => void calls.push(`drop ${t}`)),
    done: jest.fn(async (kind) => void calls.push(`done ${kind}`)),
    ...deps,
  };
  return { d, calls };
}
const cred = async () => ({ token: 'id-token', nonce: 'n' });

test('a new login is linked to the guest: same user, nothing dropped', async () => {
  const { d, calls } = setup();
  expect(await loginWithProvider('apple', cred, d)).toEqual({ ok: true, kind: 'linked' });
  expect(calls).toEqual(['link apple', 'done linked']);
  expect(d.auth.linkIdentity).toHaveBeenCalledWith({ provider: 'apple', token: 'id-token', nonce: 'n' });
});

test('a login of another account, no plan on this phone: switch at once, then the old guest is dropped', async () => {
  const { d, calls } = setup({ linkIdentity: jest.fn(async () => err('identity_already_exists')) });
  expect(await loginWithProvider('google', cred, d)).toEqual({ ok: true, kind: 'switched' });
  expect(d.confirmSwitch).not.toHaveBeenCalled();
  expect(calls).toEqual(['signin google', 'drop guest-token', 'done switched']);
});

test('this phone has a plan: asked first; Cancel changes nothing', async () => {
  const { d, calls } = setup({ linkIdentity: jest.fn(async () => err('identity_already_exists')) }, { hasPlan: jest.fn(async () => true), confirmSwitch: jest.fn(async () => false) });
  expect(await loginWithProvider('apple', cred, d)).toEqual({ ok: false, reason: 'cancelled' });
  expect(calls).toEqual([]);
});

test('this phone has a plan and the learner says yes: switched', async () => {
  const { d } = setup({ linkIdentity: jest.fn(async () => err('identity_already_exists')) }, { hasPlan: jest.fn(async () => true) });
  expect(await loginWithProvider('apple', cred, d)).toEqual({ ok: true, kind: 'switched' });
  expect(d.confirmSwitch).toHaveBeenCalledTimes(1);
});

test("the learner closes Apple's or Google's sheet: nothing happens, no error", async () => {
  const { d, calls } = setup();
  expect(await loginWithProvider('google', async () => null, d)).toEqual({ ok: false, reason: 'cancelled' });
  expect(calls).toEqual([]);
});

test('no connection: a network reason, the learner stays a guest', async () => {
  const { d } = setup({ linkIdentity: jest.fn(async () => ({ error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch' } })) });
  expect(await loginWithProvider('apple', cred, d)).toEqual({ ok: false, reason: 'network' });
  expect(d.done).not.toHaveBeenCalled();
  const thrown = setup();
  expect(await loginWithProvider('google', async () => Promise.reject(Object.assign(new Error('x'), { name: 'NetworkError' })), thrown.d)).toEqual({ ok: false, reason: 'network' });
});

test('dropping the old guest may fail: the switch still counts', async () => {
  const { d } = setup({ linkIdentity: jest.fn(async () => err('identity_already_exists')) }, { dropGuest: jest.fn(async () => Promise.reject(new Error('offline'))) });
  expect(await loginWithProvider('apple', cred, d)).toEqual({ ok: true, kind: 'switched' });
  expect(d.done).toHaveBeenCalledWith('switched');
});

test('email, new address: the code links it to the guest (email_change)', async () => {
  const { d, calls } = setup();
  expect(await sendEmailCode('a@b.co', d)).toEqual({ ok: true, mode: 'link' });
  expect(await verifyEmailCode('a@b.co', '123456', 'link', d)).toEqual({ ok: true, kind: 'linked' });
  expect(calls).toEqual(['updateUser', 'verify email_change', 'done linked']);
});

test('email of another account: a sign-in code, then the old guest is dropped', async () => {
  const { d, calls } = setup({ updateUser: jest.fn(async () => err('email_exists')) });
  expect(await sendEmailCode('a@b.co', d)).toEqual({ ok: true, mode: 'signin' });
  expect(d.auth.signInWithOtp).toHaveBeenCalledWith({ email: 'a@b.co', options: { shouldCreateUser: false } });
  expect(await verifyEmailCode('a@b.co', '123456', 'signin', d)).toEqual({ ok: true, kind: 'switched' });
  expect(calls).toEqual(['otp', 'verify email', 'drop guest-token', 'done switched']);
});

test('email of another account and a plan on this phone: asked before the code is sent', async () => {
  const { d, calls } = setup({ updateUser: jest.fn(async () => err('email_exists')) }, { hasPlan: jest.fn(async () => true), confirmSwitch: jest.fn(async () => false) });
  expect(await sendEmailCode('a@b.co', d)).toEqual({ ok: false, reason: 'cancelled' });
  expect(calls).toEqual([]);
});

test('a wrong or old code: code_wrong, nothing changes', async () => {
  const { d } = setup({ verifyOtp: jest.fn(async () => err('otp_expired')) });
  expect(await verifyEmailCode('a@b.co', '000000', 'link', d)).toEqual({ ok: false, reason: 'code_wrong' });
  expect(d.done).not.toHaveBeenCalled();
});

test('too many codes, and a bad address, have their own reasons', async () => {
  expect(await sendEmailCode('a@b.co', setup({ updateUser: jest.fn(async () => err('over_email_send_rate_limit')) }).d)).toEqual({ ok: false, reason: 'too_many' });
  expect(await sendEmailCode('a@b.co', setup({ updateUser: jest.fn(async () => err('email_address_invalid')) }).d)).toEqual({ ok: false, reason: 'email_bad' });
});
