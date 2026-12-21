import { identify, setPerson } from '@/analytics';
import { withRoundFacts } from '@/analytics/watch';
import { createApi } from '@/api/client';
import { backend } from '@/config/backend';
import { setVoiceAsker } from '@/review/voice-asker';

import { ensureGuest } from './guest';
import { setMe } from './me-store';
import { clearOnFreshInstall, forgetOldSession } from './session-storage';
import { startSession } from './start-session';
import { supabase } from './supabase';

export const api = createApi({
  baseUrl: backend.apiUrl,
  getToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
  analytics: { track: withRoundFacts, person: setPerson }, // the events of every server call (docs/events.md)
});
// A speaker whose word has no sound yet asks the server for it (src/review/speak.ts).
setVoiceAsker((word, cardId) => api.wordVoice(word, cardId));

// Called once from the root layout. Never blocks the screen and never throws.
// On a fresh install the old session is removed again once the login client is done with it (`getSession` waits for
// the client's start): a new guest, never the account of the deleted app (session-storage.ts, `forgetOldSession`).
export async function bootSession() {
  const me = await startSession({ clearOnFreshInstall: async () => (await clearOnFreshInstall(), forgetOldSession(() => supabase.auth.getSession())), ensureGuest: () => ensureGuest(supabase.auth), fetchMe: api.fetchMe });
  setMe(me, { unreached: me === null });
  if (me) identify(me.id); // analytics knows the learner by the guest id only

}
