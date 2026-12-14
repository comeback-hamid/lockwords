import { importPKCS8, SignJWT } from 'jose';

import { reasonOf } from '../monitoring.js';

// Delete account, part two (docs/product.md 8): after our rows are gone, the login at Supabase goes too, and for an
// Apple login Apple's token is revoked (Apple's rule for apps with Sign in with Apple). Never throws: our rows are
// already removed, so a failure here is only logged. Never logs a code, a token or a key.
export type LoginRemover = { remove(userId: string, appleCode?: string): Promise<void> };

type AppleSettings = { teamId: string; keyId: string; key: string; clientId: string };
type Settings = { supabaseUrl: string; secretKey?: string; apple?: AppleSettings; fetch?: typeof fetch; log?: (line: string) => void; timeoutMs?: number };

const APPLE = 'https://appleid.apple.com';

export function createLoginRemover({ supabaseUrl, secretKey, apple, fetch: send = fetch, log = (l) => console.error(l), timeoutMs = 10_000 }: Settings): LoginRemover {
  const call = async (url: string, init: RequestInit) => {
    const res = await send(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`answered ${res.status}`);
    return res;
  };

  async function revokeApple(code: string, a: AppleSettings) {
    const now = Math.floor(Date.now() / 1000);
    const clientSecret = await new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: a.keyId })
      .setIssuer(a.teamId)
      .setIssuedAt(now)
      .setExpirationTime(now + 300)
      .setAudience(APPLE)
      .setSubject(a.clientId)
      .sign(await importPKCS8(a.key.replace(/\\n/g, '\n'), 'ES256'));
    const form = (fields: Record<string, string>) => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() });
    const swap = (await (await call(`${APPLE}/auth/token`, form({ grant_type: 'authorization_code', code, client_id: a.clientId, client_secret: clientSecret }))).json()) as { refresh_token?: string; access_token?: string };
    const token = swap.refresh_token ?? swap.access_token;
    if (!token) throw new Error('no_token');
    await call(`${APPLE}/auth/revoke`, form({ token, token_type_hint: swap.refresh_token ? 'refresh_token' : 'access_token', client_id: a.clientId, client_secret: clientSecret }));
  }

  return {
    async remove(userId, appleCode) {
      if (appleCode && apple) {
        try {
          await revokeApple(appleCode, apple);
        } catch (error) {
          log(`apple revoke failed ${new Date().toISOString()} ${reasonOf(error)}`);
        }
      }
      if (!secretKey) return;
      try {
        const res = await send(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE', headers: { apikey: secretKey, Authorization: `Bearer ${secretKey}` }, signal: AbortSignal.timeout(timeoutMs) });
        if (!res.ok && res.status !== 404) throw new Error(`answered ${res.status}`);
      } catch (error) {
        log(`login delete failed ${new Date().toISOString()} ${reasonOf(error)}`);
      }
    },
  };
}
