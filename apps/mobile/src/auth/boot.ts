import { createApi } from '@/api/client';
import { backend } from '@/config/backend';

import { ensureGuest } from './guest';
import { setMe } from './me-store';
import { clearOnFreshInstall, forgetOldSession } from './session-storage';
import { startSession } from './start-session';
import { supabase } from './supabase';

export const api = createApi({
  baseUrl: backend.apiUrl,
  getToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
});

// Called once from the root layout. Never blocks the screen and never throws.
// On a fresh install the old session is removed again once the login client is done with it (`getSession` waits for
// the client's start): a new guest, never the account of the deleted app (session-storage.ts, `forgetOldSession`).
export async function bootSession() {
  setMe(await startSession({ clearOnFreshInstall: async () => (await clearOnFreshInstall(), forgetOldSession(() => supabase.auth.getSession())), ensureGuest: () => ensureGuest(supabase.auth), fetchMe: api.fetchMe }));
}
