import { AppState } from 'react-native';

import { refreshAccess } from '@/access/access';
import { getMe, onMe } from '@/auth/me-store';
import { forgetTrialReminder, hasTrialReminder } from '@/notifications/trial';

import { getStore } from './store';

// Root layout, once the session is there: the store knows the learner by our user id, also after a log in, a log out
// or Delete account made another learner (the plan is then read again). Returns the stop.
export function startPurchases(): () => void {
  const store = getStore();
  let last = getMe()?.id ?? null;
  if (last) void store?.link(last).catch(() => {});
  const stopMe = onMe((me) => {
    if (!me || me.id === last) return;
    last = me.id;
    void Promise.resolve(store?.link(me.id)).catch(() => {});
    void refreshAccess();
  });
  // Cancelled in the App Store: no "your trial ends" any more.
  const check = () => void dropOldReminder().catch(() => {});
  check();
  const app = AppState.addEventListener('change', (s) => s === 'active' && check());
  return () => (stopMe(), app.remove());
}

async function dropOldReminder() {
  const store = getStore();
  if (!store || !(await hasTrialReminder())) return;
  const s = await store.status();
  if (!s.trial || !s.willRenew) await forgetTrialReminder();
}

// A guest with Pro logs in to an account that exists already (src/auth/login-deps.ts): what was paid goes along.
export async function movePro(userId: string): Promise<void> {
  const store = getStore();
  if (!store) return;
  await store.link(userId);
  await store.move();
}
