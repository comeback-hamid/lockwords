import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import { useT } from '@/i18n';
import { colors, type } from '@/theme/theme';

const WIDE = 320; // the skipped line is longer than the line it stands in for (Figma PR3: 250 wide)

// The quiet line under a quick check (Figma V3 PR1: "Swipe to skip"). While the check is dragged it says what a swipe
// does (Figma PR3: "Skipped · it comes back as a normal card"); the two lines cross-fade with the drag (`lead`, 0..1).
// Keyed by the check: a new check starts from rest.
export function SkipHint({ lead }: { lead: SharedValue<number> }) {
  const t = useT();
  useEffect(() => lead.set(0), [lead]);
  const rest = useAnimatedStyle(() => ({ opacity: 1 - lead.get() }));
  const moving = useAnimatedStyle(() => ({ opacity: lead.get() }));
  return (
    <View style={styles.box}>
      <Animated.View testID="skip-hint-rest" style={rest}>
        <Text style={[type.caption, styles.muted]}>{t('review.check.skipHint')}</Text>
      </Animated.View>
      <Animated.View testID="skip-hint-moving" style={[styles.moving, moving]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={[type.caption, styles.muted, styles.center]}>{t('review.check.skipped')}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  moving: { position: 'absolute', width: WIDE },
  muted: { color: colors.muted },
  center: { textAlign: 'center' },
});
