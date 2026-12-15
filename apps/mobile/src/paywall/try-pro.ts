import { markBought } from '@/access/access';

import { openPaywall, type PaywallFrom } from './open';

// A "Try Pro" tap: the paywall, and right after a purchase or a restore no limits (the server is asked again).
export async function tryPro(from: PaywallFrom): Promise<boolean> {
  const answer = await openPaywall({ from }).catch(() => 'closed' as const);
  if (answer === 'closed') return false;
  await markBought();
  return true;
}
