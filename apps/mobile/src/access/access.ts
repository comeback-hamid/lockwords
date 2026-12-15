import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { setPerson } from '@/analytics';
import type { components } from '@/api/schema';
import { api } from '@/auth/boot';
import * as KeyStore from '@/platform/key-store';

// free-limits (openspec/changes/free-limits, specs/access/mobile): who the learner is to the paywall, from
// `GET /v1/access`. Read at start, when the app comes to the front and after a purchase or a restore. The last answer
// is kept on the phone (`lockwords.access`, in SECURE_KEYS) for offline use. Never read = not limited.
// Right after a purchase the app acts as Pro before the server knows (`markBought`).
export type Access = components['schemas']['Access'];
export const ACCESS_KEY = 'lockwords.access';
export const platform = () => Platform.OS; // 'ios' | 'android' | 'web'; the server limits only the platforms it lists

const BOUGHT: Access = { plan: 'pro', limited: false, limits: { practiceMinutesPerDay: null, widget: true }, usedMinutesToday: 0, trialAvailable: false };
let access: Access | null = null;
const listeners = new Set<() => void>();
const set = (next: Access | null) => {
  access = next;
  listeners.forEach((l) => l());
};

export const accessNow = () => access;
export function useAccess(): Access | null {
  return useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), accessNow, accessNow);
}

export async function loadAccess(): Promise<void> {
  try {
    const text = await KeyStore.getItemAsync(ACCESS_KEY);
    if (text) set(JSON.parse(text) as Access);
  } catch {
    // A broken value: not limited until the server answers.
  }
}
function keep(next: Access) {
  set(next);
  setPerson({ plan: next.plan });
  void Promise.resolve()
    .then(() => KeyStore.setItemAsync(ACCESS_KEY, JSON.stringify(next)))
    .catch(() => {});
}
/** Ask the server. A failed read keeps the last answer. */
export async function refreshAccess(): Promise<void> {
  try {
    keep(await api.fetchAccess(platform()));
  } catch {
    // Offline: the kept answer stands.
  }
}
// After a purchase: the server reads the store again. No answer: the plain read.
async function refreshFromStore(): Promise<void> {
  try {
    keep(await api.refreshAccess(platform()));
  } catch {
    await refreshAccess();
  }
}
/** The paywall said `purchased` or `restored`: no limits from now, then the server's answer. */
export async function markBought(): Promise<void> {
  keep(access ? { ...access, plan: access.plan === 'free' ? 'pro' : access.plan, limited: false, limits: { ...access.limits, practiceMinutesPerDay: null } } : BOUGHT);
  await refreshFromStore().then(() => {
    if (access?.limited) keep({ ...access, limited: false, limits: { ...access.limits, practiceMinutesPerDay: null } }); // the store is slow to tell the server
  });
}
// Root layout: once after the session is there; again whenever the app comes to the front. Returns the stop.
export function startAccess(): () => void {
  void loadAccess().then(refreshAccess);
  const sub = AppState.addEventListener('change', (s) => s === 'active' && void refreshAccess());
  return () => sub.remove();
}
// Delete account, and tests.
export async function forgetAccess(): Promise<void> {
  set(null);
  await Promise.resolve()
    .then(() => KeyStore.deleteItemAsync(ACCESS_KEY))
    .catch(() => {});
}
