// The browser has no notifications (device.web.ts), and no store.
export const TRIAL_REMINDER_KEY = 'lockwords.trialReminder';
export const TRIAL_KIND = 'trial-ends';
export async function planTrialReminder(): Promise<void> {}
export async function keepTrialReminder(_: { title: string; body: string; at: Date }): Promise<void> {}
export const hasTrialReminder = async () => false;
export async function forgetTrialReminder(): Promise<void> {}
