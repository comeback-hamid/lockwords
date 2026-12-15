import { router } from 'expo-router';
import { Alert, Platform } from 'react-native';

import { track } from '@/analytics';
import { t } from '@/i18n';

import { canSell } from './store';

// The one door to the paywall (openspec/changes/free-limits, design 5; paywall-v3). Every "Try Pro" button and link
// calls `openPaywall({ from })`: it opens the page (src/app/paywall.tsx) and answers once the page is gone.
// Where nothing can be sold yet (Android, the web, an iPhone build without RevenueCat's key): "coming soon", `closed`.
export type PaywallFrom = 'minutes_used' | 'minutes_link' | 'done_link' | 'first_round';
export type PaywallAnswer = 'purchased' | 'restored' | 'closed';

let waiting: ((answer: PaywallAnswer) => void) | null = null;

export function openPaywall({ from }: { from: PaywallFrom }): Promise<PaywallAnswer> {
  if (from !== 'first_round') track('upgrade_tapped', { from });
  if (canSell()) {
    waiting?.('closed'); // never two pages
    return new Promise((done) => {
      waiting = done;
      router.push({ pathname: '/paywall', params: { from } });
    });
  }
  return new Promise((done) => {
    if (Platform.OS === 'web') {
      window.alert(`${t('paywall.soon.title')}\n\n${t('paywall.soon.line')}`);
      return done('closed');
    }
    Alert.alert(t('paywall.soon.title'), t('paywall.soon.line'), [{ text: t('common.close'), onPress: () => done('closed') }], { cancelable: true, onDismiss: () => done('closed') });
  });
}

// The page says how it ended. Called again when it goes away (a swipe, the back button): only the first one counts.
export function answerPaywall(answer: PaywallAnswer) {
  const done = waiting;
  waiting = null;
  done?.(answer);
}
