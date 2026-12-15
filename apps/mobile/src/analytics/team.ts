import { isDevice } from 'expo-device';

import * as KeyStore from '@/platform/key-store';

import { setPerson } from './index';

// Phones of our own team (docs/events.md, "Our own team"). Open `lockwords://review?team=on` once on the phone: every
// person on it, now and after Delete account, gets `$internal_or_test_user`. PostHog's own cohort "Internal / Test
// users" reads that property, so the switch "Filter out internal and test users" leaves them out of a chart.
// `?team=off` turns it off. A simulator or an emulator is always ours.
export const TEAM_KEY = 'lockwords.teamPhone'; // NOT in SECURE_KEYS on purpose: it stays over Delete account and a reinstall

// null = the link is not about this.
export function teamFromUrl(url: string | null): boolean | null {
  const match = url ? /^lockwords:\/\/\/?review\/?\?(?:.*&)?team=(on|off)(?:[&#]|$)/i.exec(url) : null;
  return match ? match[1]!.toLowerCase() === 'on' : null;
}

const mark = (on: boolean) => setPerson({ $internal_or_test_user: on });

export async function setTeamPhone(on: boolean): Promise<void> {
  mark(on);
  try {
    if (on) await KeyStore.setItemAsync(TEAM_KEY, '1');
    else await KeyStore.deleteItemAsync(TEAM_KEY);
  } catch {
    // Not kept: marked until the app closes.
  }
}

// At app start. `real` = a real phone, not a simulator.
export async function loadTeamPhone(real: boolean = isDevice): Promise<void> {
  if (!real) return mark(true);
  const kept = await KeyStore.getItemAsync(TEAM_KEY).catch(() => null);
  if (kept === '1') mark(true);
}
