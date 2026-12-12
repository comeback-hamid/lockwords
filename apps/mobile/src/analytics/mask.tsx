import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

// Hides what is inside from PostHog's screen recording (openspec b19-session-replay). The same trick as PostHog's
// own PostHogMaskView: the label "ph-no-capture" marks the part to hide; `importantForAccessibility="no"` keeps
// the label away from the screen reader on Android, and `collapsable={false}` keeps the view on the phone, or the
// recording could not find it. The wrapper stretches across its row, so a bubble inside lays out as before.
export const NO_CAPTURE = 'ph-no-capture';

export function MaskView({ children }: { children: ReactNode }) {
  return (
    <View accessibilityLabel={NO_CAPTURE} importantForAccessibility="no" collapsable={false} testID="replay-mask" style={styles.mask}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ mask: { alignSelf: 'stretch' } });
