import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { feelOn, loadFeel } from '@/feel/setting';

// Gentle taps (round 5, part B). iOS's light and soft impacts, never a long buzz: React Native's `Vibration`
// can only make one strong buzz on iOS, so every tap goes through here.
// light: a swipe, a button that adds something · soft: Kai's message comes in · medium: the round card
// success: a right answer, a big celebration · warning: a wrong answer
export type TapKind = 'light' | 'soft' | 'medium' | 'success' | 'warning';

const IMPACT = {
  light: Haptics.ImpactFeedbackStyle.Light,
  soft: Haptics.ImpactFeedbackStyle.Soft,
  medium: Haptics.ImpactFeedbackStyle.Medium,
} as const;

void loadFeel();

export function tap(kind: TapKind) {
  if (!feelOn() || Platform.OS === 'web') return; // a browser has no taps
  const done =
    kind === 'success'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : kind === 'warning'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
        : Haptics.impactAsync(IMPACT[kind]);
  void done?.catch(() => {});
}
