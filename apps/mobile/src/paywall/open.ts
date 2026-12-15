import { Alert, Platform } from 'react-native';

import { track } from '@/analytics';
import { t } from '@/i18n';

// The one door to the paywall (openspec/changes/free-limits, design 5). Every "Try Pro" button and link calls
// `openPaywall({ from })`. The paywall change (RevenueCat) replaces the body of this file and keeps its shape.
// Until then a stand-in: "Lockwords Pro is coming soon" with Close, which answers `closed`.
export type PaywallFrom = 'minutes_used' | 'minutes_link' | 'done_link';
export type PaywallAnswer = 'purchased' | 'restored' | 'closed';

export function openPaywall({ from }: { from: PaywallFrom }): Promise<PaywallAnswer> {
  track('upgrade_tapped', { from });
  return new Promise((done) => {
    if (Platform.OS === 'web') {
      window.alert(`${t('paywall.soon.title')}\n\n${t('paywall.soon.line')}`);
      return done('closed');
    }
    Alert.alert(t('paywall.soon.title'), t('paywall.soon.line'), [{ text: t('common.close'), onPress: () => done('closed') }], { cancelable: true, onDismiss: () => done('closed') });
  });
}
