import * as KeyStore from '@/platform/key-store';
import { newState, type RateState } from '@/rate/rule';

// What "Rate the app" keeps on the phone (src/rate/rule.ts), as one small JSON value.
export const RATE_KEY = 'lockwords.rate'; // listed in SECURE_KEYS, so a fresh install and Delete account clear it

const valid = (s: unknown): s is RateState => {
  if (!s || typeof s !== 'object') return false;
  const r = s as Record<string, unknown>;
  return (
    typeof r.firstDay === 'string' &&
    typeof r.days === 'number' &&
    (r.lastDay === null || typeof r.lastDay === 'string') &&
    Array.isArray(r.asked) &&
    r.asked.every((a) => typeof a === 'number') &&
    (r.version === null || typeof r.version === 'string') &&
    (r.first === undefined || r.first === null || typeof r.first === 'string')
  );
};

// Nothing kept yet (a new install, after Delete account) or a broken value: a new state that starts now.
export async function readRateState(now: Date = new Date()): Promise<RateState> {
  try {
    const text = await KeyStore.getItemAsync(RATE_KEY);
    const kept: unknown = text ? JSON.parse(text) : null;
    return valid(kept) ? kept : newState(now);
  } catch {
    return newState(now);
  }
}

// The Review tab came into view: the first time on this phone is kept as the install day.
export async function startRateState(now: Date): Promise<void> {
  try {
    if (!(await KeyStore.getItemAsync(RATE_KEY))) await saveRateState(newState(now));
  } catch {
    // no store: the first round card starts it
  }
}

export async function saveRateState(state: RateState): Promise<void> {
  await KeyStore.setItemAsync(RATE_KEY, JSON.stringify(state)).catch(() => {});
}
