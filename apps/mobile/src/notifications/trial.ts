import * as Notifications from 'expo-notifications';
import { IosAuthorizationStatus } from 'expo-notifications';

import * as KeyStore from '@/platform/key-store';

// paywall-v3: "We'll remind you before your trial ends": one notification, planned on the phone when the trial starts.
// It is kept in `lockwords.trialReminder` (in SECURE_KEYS), because the daily word reminder clears every waiting
// notification when it plans its own (device.ts): after that this one is planned again.
export const TRIAL_REMINDER_KEY = 'lockwords.trialReminder';
export const TRIAL_KIND = 'trial-ends';
export type TrialReminder = { title: string; body: string; at: string };

async function kept(): Promise<TrialReminder | null> {
  try {
    const v = JSON.parse((await KeyStore.getItemAsync(TRIAL_REMINDER_KEY)) ?? 'null') as TrialReminder | null;
    return v && typeof v.at === 'string' && !Number.isNaN(Date.parse(v.at)) ? v : null;
  } catch {
    return null;
  }
}

/** Plans the kept reminder again. Never throws; nothing to do when there is none, or its time is over. */
export async function planTrialReminder(now = new Date()): Promise<void> {
  try {
    const r = await kept();
    if (!r || new Date(r.at) <= now) return;
    const p = await Notifications.getPermissionsAsync();
    if (!p.granted && p.ios?.status !== IosAuthorizationStatus.PROVISIONAL) return;
    await Notifications.scheduleNotificationAsync({
      identifier: TRIAL_KIND, // the same name replaces the one that waits
      content: { title: r.title, body: r.body, data: { kind: TRIAL_KIND } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(r.at) },
    });
  } catch {
    // Planned at the next start.
  }
}
export async function keepTrialReminder(r: { title: string; body: string; at: Date }): Promise<void> {
  await KeyStore.setItemAsync(TRIAL_REMINDER_KEY, JSON.stringify({ ...r, at: r.at.toISOString() })).catch(() => {});
  await planTrialReminder();
}
export const hasTrialReminder = async () => (await kept()) !== null;

// The trial was cancelled or is over, or the learner is gone from this phone.
export async function forgetTrialReminder(): Promise<void> {
  await Promise.resolve().then(() => KeyStore.deleteItemAsync(TRIAL_REMINDER_KEY)).catch(() => {});
  await Promise.resolve().then(() => Notifications.cancelScheduledNotificationAsync(TRIAL_KIND)).catch(() => {});
}
