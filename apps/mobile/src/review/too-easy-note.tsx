import { StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import { useT } from '@/i18n';
import { colors, lift, radius, space, type } from '@/theme/theme';

// After a swipe up (Too easy) the card leaves and nothing else changes on the screen, so a learner may not know it
// worked (walkthrough 2026-12-08, #2). Figma V3 has no frame for it (R5 shows only the TOO EASY stamp during the swipe),
// so a short note in the Too easy colors shows over the bottom of the card for about 2 s (`TOO_EASY_NOTE_MS`). It never
// takes a touch; a screen reader hears it once.
export const TOO_EASY_NOTE_MS = 2000;
const FADE_MS = 200;

export function TooEasyNote() {
  const t = useT();
  return (
    <Animated.View testID="too-easy-note" entering={FadeIn.duration(FADE_MS)} exiting={FadeOut.duration(FADE_MS)} pointerEvents="none" style={styles.note}>
      <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[type.small, styles.text]}>
        {t('review.round.tooEasyNote')}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Over the bottom of the card stack (where TAP TO FLIP is), above the cards.
  note: { position: 'absolute', bottom: space[16], alignSelf: 'center', zIndex: 10, elevation: 10, paddingHorizontal: space[16], paddingVertical: space[8], borderRadius: radius.pill, backgroundColor: colors.tooEasyTint, ...lift },
  text: { color: colors.tooEasy, textAlign: 'center' },
});
