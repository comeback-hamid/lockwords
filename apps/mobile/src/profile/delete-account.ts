import { identify, reset, track } from '@/analytics';
import { forgetPlan } from '@/decks/plan-cache';
import { api } from '@/auth/boot';
import { ensureGuest } from '@/auth/guest';
import { setMe } from '@/auth/me-store';
import { SECURE_KEYS, sessionStorage } from '@/auth/session-storage';
import { startSession } from '@/auth/start-session';
import { supabase } from '@/auth/supabase';
import { forgetEditHint } from '@/decks/edit-hint';
import { applyAppLanguage } from '@/i18n/app-language';
import { forgetAiPermission } from '@/onboarding/ai-permission';
import { forgetOnboardingFinished } from '@/onboarding/finished';
import { resetAnswers } from '@/onboarding/store';
import { forgetPreloadedKai } from '@/kai-tab/preload';
import { forgetReminders } from '@/notifications/sync';
import { forgetTrialReminder, TRIAL_REMINDER_KEY } from '@/notifications/trial';
import { forgetAccess } from '@/access/access';
import { rememberTranslation } from '@/components/chat/use-translation';
import { clearReviewDot } from '@/review/dot';
import { forgetKaiHint } from '@/review/kai-hint';
import { forgetKaiNoticeRead } from '@/review/kai-notice';
import { setRound } from '@/review/round-store';
import { clearWidget } from '@/widgets/sync';

// "Delete account" (docs/product.md 8). The server removes everything of this learner first (and their login; for an
// Apple login `appleCode` lets it revoke Apple's token): if that fails this throws and the phone keeps all it has.
// Then the phone forgets the learner (the session, every saved setting, the widget's words) and signs in as a new
// guest. The caller opens the first intro card.
export async function deleteAccount(appleCode?: string): Promise<void> {
  await api.deleteMe(appleCode);
  await forgetThisPhone();
}

// Log out (docs/product.md 8): the account stays on the server; this phone forgets it, as after Delete account.
export async function logOut(): Promise<void> {
  track('logged_out');
  await forgetThisPhone();
}

// The phone forgets the learner and signs in as a new guest. `keep`: saved keys that stay (a switch to another
// account keeps this phone's own settings: app language, reminder, practice minutes; openspec login, "Second phone").
export async function forgetThisPhone({ keep = [], newGuest = true }: { keep?: readonly string[]; newGuest?: boolean } = {}): Promise<void> {
  reset(); // analytics: the next learner is a new person
  const quiet = (work: Promise<unknown>) => work.catch(() => {});
  await quiet(clearWidget());
  if (!keep.includes(TRIAL_REMINDER_KEY)) await quiet(forgetTrialReminder()); // first: forgetReminders plans a kept one again
  await quiet(forgetReminders()); // no reminder waits for a learner who is gone
  await quiet(forgetAccess()); // free-limits: the kept plan goes with the learner
  if (newGuest) await quiet(supabase.auth.signOut({ scope: 'local' })); // this phone only
  // What is kept in memory, so the app is new without a restart.
  setMe(null);
  setRound([]);
  resetAnswers();
  forgetEditHint();
  forgetPlan(); // the plan and decks read ahead (build 12)
  if (!keep.includes('lockwords.appLanguage')) applyAppLanguage({}); // the phone's language (else English), as on a fresh install
  await clearReviewDot();
  forgetKaiNoticeRead();
  forgetKaiHint();
  forgetPreloadedKai();
  rememberTranslation(null);
  // Last, so nothing above writes a key again. A switch keeps its new session (SECURE_KEYS[0]).
  for (const key of SECURE_KEYS) if (!keep.includes(key) && (newGuest || key !== SECURE_KEYS[0])) await quiet(sessionStorage.removeItem(key));
  forgetAiPermission();
  forgetOnboardingFinished();
  if (!newGuest) return;
  // A new guest. With no network the app still opens; the sign-in is tried again at the next start.
  const me = await startSession({ clearOnFreshInstall: async () => {}, ensureGuest: () => ensureGuest(supabase.auth), fetchMe: api.fetchMe });
  setMe(me);
  if (me) identify(me.id);
}
