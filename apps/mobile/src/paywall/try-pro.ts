import { accessNow, markBought } from '@/access/access';
import { askToSaveAfterPurchase } from '@/auth/save-ask';
import * as KeyStore from '@/platform/key-store';

import { openPaywall, type PaywallFrom } from './open';
import { canSell } from './store';

// The paywall, and right after a purchase or a restore no limits (the server is asked again).
async function open(from: PaywallFrom) {
  const answer = await openPaywall({ from }).catch(() => 'closed' as const);
  if (answer !== 'closed') await markBought();
  return answer;
}

// A "Try Pro" tap. After a purchase a guest is asked to log in, so they never lose what they paid for (product.md 8).
export async function tryPro(from: PaywallFrom): Promise<boolean> {
  const answer = await open(from);
  if (answer === 'purchased') await askToSaveAfterPurchase();
  return answer !== 'closed';
}

// After the very first session and the rating ask (docs/product.md 9): the paywall by itself, once per phone, only for
// a learner the server limits. So it starts together with the limits. true = they bought: the caller goes on to the
// next page first, then asks them to log in.
export const FIRST_PAYWALL_KEY = 'lockwords.firstPaywall'; // in SECURE_KEYS
export async function firstRoundPaywall(): Promise<boolean> {
  if (!canSell() || !accessNow()?.limited) return false;
  if ((await KeyStore.getItemAsync(FIRST_PAYWALL_KEY).catch(() => '1')) === '1') return false;
  await KeyStore.setItemAsync(FIRST_PAYWALL_KEY, '1').catch(() => {});
  return (await open('first_round')) === 'purchased';
}
