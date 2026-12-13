import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { practiceTouch, usePracticeClock } from './session';

// Hamid, 2026-12-13 (docs/product.md 7.2 "Practice minutes"): the practice clock counts on every screen while the
// learner is active. This view sits at the root of the app: every touch, drag or scroll start anywhere under it (the
// pop-ups too) is a touch for the clock. Typing counts in the text fields (`TextField`, the chat box). It sees the touch
// and lets it go on: it never takes it from a button or a swipe.
const seen = () => {
  practiceTouch();
  return false;
};

export function PracticeActivity({ on, children }: { on: boolean; children: ReactNode }) {
  usePracticeClock(on);
  return (
    <View style={styles.fill} onTouchStart={practiceTouch} onTouchMove={practiceTouch} onStartShouldSetResponderCapture={seen}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
