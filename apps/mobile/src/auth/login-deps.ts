import { accessNow } from '@/access/access';
import { identify, track } from '@/analytics';
import { api } from '@/auth/boot';
import type { LoginAuth, LoginDeps, Method, Result } from '@/auth/login';
import { setMe } from '@/auth/me-store';
import { supabase } from '@/auth/supabase';
import { backend } from '@/config/backend';
import { GOOGLE_WAIT_MS } from '@/config/login';
import { forgetOnboardingFinished, markOnboardingFinished } from '@/onboarding/finished';
import { forgetThisPhone } from '@/profile/delete-account';
import { forgetSaveAsk } from '@/auth/save-ask';
import { movePro } from '@/paywall/start';

// The real parts behind src/auth/login.ts: Supabase, our server and this phone's stores.

// This phone's own settings stay when it switches to a saved account (openspec login, "Second phone").
export const KEEP_ON_SWITCH = ['lockwords.appLanguage', 'lockwords.appLanguageOwn', 'lockwords.reminder', 'lockwords.moreMinutes', 'lockwords.rate', 'lockwords.feel', 'lockwords.trialReminder', 'lockwords.firstPaywall'] as const;

const hasPlan = () => api.fetchPlanStatus().then(() => true, () => false);

async function done(kind: 'linked' | 'switched') {
  const paid = kind === 'switched' && (accessNow()?.plan ?? 'free') !== 'free'; // the guest bought Pro on this phone
  if (kind === 'switched') {
    // Another learner: what the phone knew about the guest goes, its settings stay, the new session stays.
    await forgetThisPhone({ keep: KEEP_ON_SWITCH, newGuest: false });
    if (await hasPlan()) await markOnboardingFinished();
    else forgetOnboardingFinished();
  }
  await forgetSaveAsk(); // logged in: the app asks no more
  const me = await api.fetchMe().catch(() => null);
  if (me && paid) await movePro(me.id).catch(() => {}); // before `setMe`: the plan is read again then (paywall/start.ts)
  setMe(me);
  if (me) identify(me.id);
}

// The empty guest this phone leaves behind is removed with its own token (DELETE /v1/me).
async function dropGuest(token: string) {
  await fetch(`${backend.apiUrl}/v1/me`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
}

export function loginDeps(confirmSwitch: () => Promise<boolean>): LoginDeps {
  return {
    auth: supabase.auth as unknown as LoginAuth,
    guestToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
    learner: async () => {
      const user = (await supabase.auth.getSession()).data.session?.user;
      return user ? { id: user.id, isGuest: user.is_anonymous === true } : null;
    },
    hasPlan,
    confirmSwitch,
    dropGuest,
    done,
  };
}

// Iran without a VPN: Google's servers do not answer. Asked before Google's sheet opens, so the learner gets a clear
// line within GOOGLE_WAIT_MS instead of a sheet that never loads.
export async function googleReachable(wait = GOOGLE_WAIT_MS): Promise<boolean> {
  try {
    await fetch('https://accounts.google.com/generate_204', { mode: 'no-cors', signal: AbortSignal.timeout(wait) });
    return true;
  } catch {
    return false;
  }
}

// The events of one try (docs/events.md). No email, no token.
export function trackResult(method: Method, r: Result) {
  if (r.ok) track('login_done', { method, result: r.kind });
  else track('login_failed', { method, reason: r.reason });
}
