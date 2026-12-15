import { useSyncExternalStore } from 'react';

import { shouldAsk, type Ask, type SaveAskState } from '@/auth/save-ask-rule';
import * as KeyStore from '@/platform/key-store';
import { readRateState } from '@/rate/state';
import { appNow } from '@/review/dev-clock';
import { reviewDayOf } from '@/review/round-keeper';

// What the app keeps for its own asks to log in (save-ask-rule.ts). One small JSON value on the phone.
export const SAVE_ASK_KEY = 'lockwords.loginAsk'; // in SECURE_KEYS: a fresh install and Delete account clear it
const empty: SaveAskState = { lastShown: null, afterPurchase: false };

async function read(): Promise<SaveAskState> {
  try {
    const v = JSON.parse((await KeyStore.getItemAsync(SAVE_ASK_KEY)) ?? 'null') as Partial<SaveAskState> | null;
    return { lastShown: typeof v?.lastShown === 'string' ? v.lastShown : null, afterPurchase: v?.afterPurchase === true };
  } catch {
    return empty;
  }
}
const write = (s: SaveAskState) => KeyStore.setItemAsync(SAVE_ASK_KEY, JSON.stringify(s)).catch(() => {});

// The hook for the paywall (another change calls it right after a purchase): from now on the app opens the log in page
// at every app open until the learner is logged in (docs/product.md 8).
export async function askToSaveAfterPurchase(): Promise<void> {
  await write({ ...(await read()), afterPurchase: true });
  bump();
}

// Logged in: no more asks.
export async function forgetSaveAsk(): Promise<void> {
  await KeyStore.deleteItemAsync(SAVE_ASK_KEY).catch(() => {});
}

// Which ask is due now, if any. The daily pop-up counts as shown once it is returned.
export async function dueAsk(isGuest: boolean): Promise<Ask | null> {
  const now = appNow();
  const today = reviewDayOf(now);
  const state = await read();
  const rate = await readRateState(now);
  const ask = shouldAsk({ isGuest, state, practice: { days: rate.days, lastDay: rate.lastDay }, today });
  if (ask === 'daily_ask') await write({ ...state, lastShown: today });
  return ask;
}

// A change the screens listen to (the paywall's hook was called while the app is open).
let version = 0;
const listeners = new Set<() => void>();
function bump() {
  version += 1;
  listeners.forEach((l) => l());
}
export function useSaveAskVersion() {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => version, () => version);
}
