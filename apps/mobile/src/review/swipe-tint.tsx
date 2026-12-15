import { StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { LTR } from '@/platform/left-to-right';
import { colors } from '@/theme/theme';

// How far the top card is pulled toward each answer (0..1 each), set by the card's drag (`useSwipe`).
export type Pull = { gotIt: number; hard: number; tooEasy: number };
export const NO_PULL: Pull = { gotIt: 0, hard: 0, tooEasy: 0 };

// Figma V3 R3, R4, R5: while a word card is dragged, the side it goes to lights up behind everything. Hard: the left
// third, pale terra. Got it: the right third, pale green. Too easy: a band at the top, butter. Under the cards and the
// top bar; it takes no touches and is not read out.
export const SIDE = '36%'; // Figma R3: 140 of 393
export const TOP_BAND = 110; // Figma R5: from the top of the screen down to the deck name

export function SwipeTint({ pull }: { pull: SharedValue<Pull> }) {
  const hard = useAnimatedStyle(() => ({ opacity: pull.get().hard }));
  const gotIt = useAnimatedStyle(() => ({ opacity: pull.get().gotIt }));
  const tooEasy = useAnimatedStyle(() => ({ opacity: pull.get().tooEasy }));
  return (
    <View style={[StyleSheet.absoluteFill, LTR]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View testID="tint-hard" style={[styles.left, hard]} />
      <Animated.View testID="tint-got-it" style={[styles.right, gotIt]} />
      <Animated.View testID="tint-too-easy" style={[styles.top, tooEasy]} />
    </View>
  );
}

// The answer hints under the card: while the card is pulled toward one answer, the other two turn gray (Figma R3–R5).
export function useHintColor(pull: SharedValue<Pull>, answer: keyof Pull, color: string) {
  return useAnimatedStyle(() => {
    const p = pull.get();
    const others = Math.max(...(Object.keys(p) as (keyof Pull)[]).filter((k) => k !== answer).map((k) => p[k]));
    return { color: interpolateColor(Math.min(1, others * 2), [0, 1], [color, colors.muted]) };
  });
}

const styles = StyleSheet.create({
  left: { position: 'absolute', top: 0, bottom: 0, left: 0, width: SIDE, backgroundColor: colors.hardTint, opacity: 0 },
  right: { position: 'absolute', top: 0, bottom: 0, right: 0, width: SIDE, backgroundColor: colors.knowTint, opacity: 0 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, height: TOP_BAND, backgroundColor: colors.tooEasyTint, opacity: 0 },
});
