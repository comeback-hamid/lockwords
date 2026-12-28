import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import type { FailReason, LoginDeps, Provider, Result } from '@/auth/login';
import { reasonOf, switched } from '@/auth/login';
import { supabase } from '@/auth/supabase';
import * as KeyStore from '@/platform/key-store';

// Apple and Google through Supabase's own page: the web app (both), and Android (Apple only). The browser leaves the
// app and comes back to `/login-callback` with a code (Supabase's PKCE flow), or with an error when the login already
// belongs to another account. What is going on is kept on the phone in the meantime (a web page reloads on the way back).
export const PENDING_KEY = 'lockwords.loginPending'; // in SECURE_KEYS
export type Pending = { provider: Provider; step: 'link' | 'signin'; guest: string | null; from: string };

const callbackUrl = () => (Platform.OS === 'web' ? `${window.location.origin}/login-callback` : 'lockwords://login-callback');
const fail = (reason: FailReason): Result => ({ ok: false, reason });

export async function readPending(): Promise<Pending | null> {
  try {
    return JSON.parse((await KeyStore.getItemAsync(PENDING_KEY)) ?? 'null') as Pending | null;
  } catch {
    return null;
  }
}

// Leaves for the provider. On the web the page goes away (this never resolves with a result); on Android the in-app
// browser comes back here and the login is finished at once.
export async function startRedirect(provider: Provider, from: string, deps: LoginDeps, step: 'link' | 'signin' = 'link', guest?: string | null): Promise<Result> {
  try {
    const pending: Pending = { provider, step, guest: guest !== undefined ? guest : await deps.guestToken(), from };
    await KeyStore.setItemAsync(PENDING_KEY, JSON.stringify(pending));
    const options = { redirectTo: callbackUrl(), skipBrowserRedirect: true };
    const r = step === 'link' ? await supabase.auth.linkIdentity({ provider, options }) : await supabase.auth.signInWithOAuth({ provider, options });
    if (r.error || !r.data.url) return fail(reasonOf(r.error));
    if (Platform.OS === 'web') {
      window.location.assign(r.data.url);
      return new Promise<Result>(() => {}); // the page leaves
    }
    const back = await WebBrowser.openAuthSessionAsync(r.data.url, callbackUrl());
    if (back.type !== 'success') {
      await KeyStore.deleteItemAsync(PENDING_KEY).catch(() => {});
      return fail('cancelled');
    }
    return await finishRedirect(back.url, deps);
  } catch (error) {
    return fail(reasonOf(error));
  }
}

// Back from the provider: the address has `code`, or `error_code`.
export async function finishRedirect(url: string, deps: LoginDeps): Promise<Result> {
  const pending = await readPending();
  await KeyStore.deleteItemAsync(PENDING_KEY).catch(() => {});
  if (!pending) return fail('other');
  const parts = new URLSearchParams([url.split('?')[1]?.split('#')[0] ?? '', url.split('#')[1] ?? ''].filter(Boolean).join('&'));
  const errorCode = parts.get('error_code') ?? parts.get('error');
  if (errorCode) {
    if (pending.step === 'link' && /identity_already_exists|already linked/i.test(`${errorCode} ${parts.get('error_description') ?? ''}`)) {
      if ((await deps.hasPlan().catch(() => true)) && !(await deps.confirmSwitch())) return fail('cancelled');
      return startRedirect(pending.provider, pending.from, deps, 'signin', pending.guest);
    }
    return fail(errorCode === 'access_denied' ? 'cancelled' : 'other');
  }
  const code = parts.get('code');
  if (!code) return fail('other');
  const learner = pending.step === 'signin' ? await deps.learner?.() : undefined; // the session is still the old one here
  const exchanged = await supabase.auth.exchangeCodeForSession(code);
  if (exchanged.error) return fail(reasonOf(exchanged.error));
  if (pending.step === 'signin') return switched(deps, { token: pending.guest, learner });
  await deps.done('linked');
  return { ok: true, kind: 'linked' };
}
