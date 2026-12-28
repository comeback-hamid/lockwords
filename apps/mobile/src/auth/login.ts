// Log in with Apple, Google or an email code (docs/product.md 8; openspec login-apple-google-email). The rules only:
// the ways in (src/auth/ways/), the screens and Supabase are passed in, so every path is tested without a phone.
// - Link first: the login is added to the guest this phone already is, so the user id and every row stay.
// - A login that belongs to another account (a second phone, after a reinstall): switch to that account. When this
//   phone's guest has a plan, ask first. Then the empty guest is dropped on the server (DELETE /v1/me with its token).
// - The same account again (a second log in): nothing is dropped and the phone keeps everything (2026-12-28: a tester
//   lost their account this way).
// Never logs a token or an email.

export type Provider = 'apple' | 'google';
export type Method = Provider | 'email';
export type FailReason = 'cancelled' | 'network' | 'code_wrong' | 'too_many' | 'email_bad' | 'not_ready' | 'other';
export type Result = { ok: true; kind: 'linked' | 'switched' } | { ok: false; reason: FailReason };
export type Credential = { token: string; nonce?: string };

type AuthError = { code?: string; name?: string; message?: string; status?: number } | null;
type Answer = Promise<{ error: AuthError }>;
export type LoginAuth = {
  linkIdentity(c: { provider: Provider; token: string; nonce?: string }): Answer;
  signInWithIdToken(c: { provider: Provider; token: string; nonce?: string }): Answer;
  updateUser(a: { email: string }): Answer;
  signInWithOtp(a: { email: string; options: { shouldCreateUser: false } }): Answer;
  verifyOtp(a: { email: string; token: string; type: 'email' | 'email_change' }): Answer;
};
export type Learner = { id: string; isGuest: boolean };
export type LoginDeps = {
  auth: LoginAuth;
  learner?(): Promise<Learner | null>; // who this phone is right now (the Supabase session)
  guestToken(): Promise<string | null>; // the login token of this phone's guest, before a switch
  hasPlan(): Promise<boolean>; // this phone's guest has a plan
  confirmSwitch(): Promise<boolean>; // "Use your saved progress?" (Figma P3g)
  dropGuest(token: string): Promise<void>; // DELETE /v1/me with the old guest's token
  done(kind: 'linked' | 'switched'): Promise<void>; // the app reads who it is again
};

const NETWORK = /fetch|network|timed? ?out|offline|connection/i;
export function reasonOf(error: unknown): FailReason {
  const e = (error ?? {}) as { code?: string; name?: string; message?: string };
  if (e.code === 'otp_expired' || e.code === 'otp_invalid' || e.code === 'invalid_otp') return 'code_wrong';
  if (e.code === 'over_email_send_rate_limit' || e.code === 'over_request_rate_limit') return 'too_many';
  if (e.code === 'email_address_invalid' || e.code === 'validation_failed') return 'email_bad';
  if (e.code === 'network' || e.name === 'AuthRetryableFetchError' || e.name === 'NetworkError' || e.name === 'TimeoutError' || NETWORK.test(e.message ?? '')) return 'network';
  return 'other';
}
const fail = (reason: FailReason): Result => ({ ok: false, reason });
const ALREADY = new Set(['identity_already_exists', 'identity_exists']);
const EMAIL_TAKEN = new Set(['email_exists', 'user_already_exists', 'email_address_exists']);

// May we leave this phone's guest? Yes when it has no plan, or the learner says so.
async function mayLeaveGuest(deps: LoginDeps) {
  return !(await deps.hasPlan().catch(() => true)) || (await deps.confirmSwitch());
}
// Who the phone is before a sign in. Read it before the session changes, then give it to `switched`.
export type Before = { token: string | null; learner: Learner | null | undefined }; // undefined: not asked
export async function whoBefore(deps: LoginDeps): Promise<Before> {
  return { token: await deps.guestToken(), learner: await deps.learner?.() };
}
// After a sign in. DELETE /v1/me removes a whole account, so only a guest that is surely another learner is dropped.
export async function switched(deps: LoginDeps, before: Before): Promise<Result> {
  const now = await deps.learner?.().catch(() => null);
  if (before.learner && now?.id === before.learner.id) {
    await deps.done('linked');
    return { ok: true, kind: 'linked' };
  }
  const mayDrop = !deps.learner || (before.learner?.isGuest === true && !!now);
  if (before.token && mayDrop) await deps.dropGuest(before.token).catch(() => {}); // an empty guest left behind is harmless
  await deps.done('switched');
  return { ok: true, kind: 'switched' };
}

// Apple or Google: `credential` opens the phone's own sheet; null = the learner closed it.
export async function loginWithProvider(provider: Provider, credential: () => Promise<Credential | null>, deps: LoginDeps): Promise<Result> {
  try {
    const cred = await credential();
    if (!cred) return fail('cancelled');
    const before = await whoBefore(deps);
    const linked = await deps.auth.linkIdentity({ provider, ...cred });
    if (!linked.error) {
      await deps.done('linked');
      return { ok: true, kind: 'linked' };
    }
    if (!ALREADY.has(linked.error.code ?? '')) return fail(reasonOf(linked.error));
    if (!(await mayLeaveGuest(deps))) return fail('cancelled');
    const signedIn = await deps.auth.signInWithIdToken({ provider, ...cred });
    if (signedIn.error) return fail(reasonOf(signedIn.error));
    return await switched(deps, before);
  } catch (error) {
    return fail(reasonOf(error));
  }
}

// Email, step 1: send a 6-digit code. `link` = a new address for this guest; `signin` = the address has an account.
export type EmailSent = { ok: true; mode: 'link' | 'signin' } | { ok: false; reason: FailReason };
export async function sendEmailCode(email: string, deps: LoginDeps): Promise<EmailSent> {
  try {
    const linked = await deps.auth.updateUser({ email });
    if (!linked.error) return { ok: true, mode: 'link' };
    if (!EMAIL_TAKEN.has(linked.error.code ?? '')) return fail(reasonOf(linked.error)) as EmailSent;
    if (!(await mayLeaveGuest(deps))) return { ok: false, reason: 'cancelled' };
    const sent = await deps.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    return sent.error ? { ok: false, reason: reasonOf(sent.error) } : { ok: true, mode: 'signin' };
  } catch (error) {
    return { ok: false, reason: reasonOf(error) };
  }
}

// Email, step 2: the code from the mail.
export async function verifyEmailCode(email: string, code: string, mode: 'link' | 'signin', deps: LoginDeps): Promise<Result> {
  try {
    const before = mode === 'signin' ? await whoBefore(deps) : null;
    const verified = await deps.auth.verifyOtp({ email, token: code, type: mode === 'link' ? 'email_change' : 'email' });
    if (verified.error) return fail(reasonOf(verified.error));
    if (before) return await switched(deps, before);
    await deps.done('linked');
    return { ok: true, kind: 'linked' };
  } catch (error) {
    return fail(reasonOf(error));
  }
}
