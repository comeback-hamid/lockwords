import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { LangText } from '@/components/lang-text';
import { PlantStage } from '@/components/plant-stage';
import { useT } from '@/i18n';
import { colors, green, lift, radius, space, type } from '@/theme/theme';

// SRS and plant growth (Hamid, 2026-12-09, item 107): "Day 2: the first sprouts appear, with a small grow animation
// when a word moves up a stage. That makes coming back feel rewarding." The card has left by the time the server says
// the word grew (a swipe never waits), so a short note shows over the bottom of the stack: the word's new plant pops
// up from the soil, with "<word> grew". About 1.8 s (`GROW_NOTE_MS`). It never takes a touch; a screen reader hears
// it once. Reduce Motion and Jest: the plant is just there.
export const GROW_NOTE_MS = 1800;
const FADE_MS = 200;
const PLANT = 32;
const animate = process.env.NODE_ENV !== 'test';

export function GrowNote({ word, stage }: { word: string; stage: number }) {
  const t = useT();
  const still = useReducedMotion() || !animate;
  const grow = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    // Up from the soil, a little too tall, then it settles.
    grow.set(withDelay(FADE_MS, withSequence(withSpring(1.25, { damping: 7, stiffness: 160 }), withTiming(1, { duration: 180 }))));
  }, [still, grow]);
  const plant = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - Math.min(1, grow.get())) * (PLANT / 2) }, { scale: 0.3 + 0.7 * grow.get() }] }));
  return (
    <Animated.View testID="grow-note" entering={FadeIn.duration(FADE_MS)} exiting={FadeOut.duration(FADE_MS)} pointerEvents="none" accessible accessibilityRole="alert" accessibilityLiveRegion="polite" accessibilityLabel={t('review.grow.spoken', { word })} style={styles.note}>
      <Animated.View style={plant}>
        <PlantStage stage={stage} size={PLANT} hidden testID="grow-note-plant" />
      </Animated.View>
      <LangText numberOfLines={1} style={[type.small, styles.text]}>
        {t('review.grow.note', { word })}
      </LangText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Over the bottom of the card stack (where TAP TO FLIP is), above the cards: the same place as the Too easy note.
  note: { position: 'absolute', bottom: space[16], alignSelf: 'center', zIndex: 10, elevation: 10, flexDirection: 'row', alignItems: 'center', gap: space[8], maxWidth: '86%', paddingLeft: space[8], paddingRight: space[16], paddingVertical: space[4], borderRadius: radius.pill, backgroundColor: colors.surface, ...lift },
  text: { color: green.forest, flexShrink: 1 },
});
