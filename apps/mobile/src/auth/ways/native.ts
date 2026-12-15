import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { GoogleSignin, isCancelledResponse, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';

import { GOOGLE } from '@/config/login';
import type { Credential } from '@/auth/login';

// The phone's own sign-in sheets (iOS and Android). The web has its own file (native.web.ts): no sheets there.
// null = the learner closed the sheet. A thrown error with name 'NetworkError' = the provider could not be reached.

const cancelled = (e: unknown) => (e as { code?: string })?.code === 'ERR_REQUEST_CANCELED' || (e as { code?: string })?.code === 'ERR_CANCELED';

// Sign in with Apple, iPhone only. Apple gets the hashed nonce; Supabase gets the plain one and checks the token.
export async function appleCredential(): Promise<Credential | null> {
  const nonce = Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  try {
    const c = await AppleAuthentication.signInAsync({ nonce: hashed, requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL] });
    return c.identityToken ? { token: c.identityToken, nonce } : null;
  } catch (e) {
    if (cancelled(e)) return null;
    throw e;
  }
}

// Delete account with an Apple login: one more Apple sheet gives a fresh code, so the server can revoke Apple's token.
// null when the learner closes it, or off the iPhone; the account is deleted anyway.
export async function appleCodeForDelete(): Promise<string | null> {
  if (Platform.OS !== 'ios') return null;
  try {
    return (await AppleAuthentication.signInAsync({ requestedScopes: [] })).authorizationCode ?? null;
  } catch {
    return null;
  }
}

let configured = false;
// Google (iOS and Android). The token is made for our web client, which Supabase checks.
export async function googleCredential(): Promise<Credential | null> {
  if (!configured) GoogleSignin.configure({ webClientId: GOOGLE.webClientId, iosClientId: GOOGLE.iosClientId });
  configured = true;
  try {
    if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const r = await GoogleSignin.signIn();
    if (isCancelledResponse(r)) return null;
    const token = r.data.idToken;
    if (!token) throw Object.assign(new Error('no id token'), { name: 'NetworkError' });
    await GoogleSignin.signOut().catch(() => {}); // the next tap shows the account picker again
    return { token };
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.SIGN_IN_CANCELLED) return null;
    if (isErrorWithCode(e) && e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) throw Object.assign(new Error('play services'), { name: 'NetworkError' });
    // Android reports "no network" as a plain error with code 7 (NETWORK_ERROR).
    if (isErrorWithCode(e) && String(e.code) === '7') throw Object.assign(new Error('google network'), { name: 'NetworkError' });
    throw e;
  }
}
