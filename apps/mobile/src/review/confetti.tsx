import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { colors, levelColors, space } from '@/theme/theme';

// Round 3, part H (docs/v2/round-3.md): a right quick-check answer gets a short burst of confetti over the top of the
// card, in the theme's greens. 0.45 s: it ends before a right answer moves on by itself (0.9 s), so the screen is
// still for a moment with the marks on it. JS only (Reanimated, already in the app): no new native package.
// It never takes a touch, so it never covers a button or slows the next item. Reduce Motion: no confetti.
export const CONFETTI_MS = 450;
const PIECES = 28;
const COLORS = [colors.button, levelColors[2], levelColors[3], levelColors[4], levelColors[5]] as const;

// One piece: where it starts (0..1 of the width), how far it flies (points), its turn, color and size.
export type Piece = { x: number; dx: number; up: number; turn: number; color: string; wide: boolean; delay: number };
// Pure, for tests: `random` gives numbers in 0..1.
export function makePieces(random: () => number = Math.random, count = PIECES): Piece[] {
  return Array.from({ length: count }, (_, i) => ({
    x: 0.15 + random() * 0.7,
    dx: (random() - 0.5) * 220,
    up: 90 + random() * 120,
    turn: (random() - 0.5) * 720,
    color: COLORS[i % COLORS.length]!,
    wide: random() > 0.5,
    delay: random() * 0.12,
  }));
}

export function Confetti({ testID = 'confetti' }: { testID?: string }) {
  const reduce = useReducedMotion();
  const [pieces] = useState(() => makePieces());
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const t = useSharedValue(0);
  useEffect(() => {
    if (!reduce) t.set(withTiming(1, { duration: CONFETTI_MS, easing: Easing.linear }));
  }, [reduce, t]);
  if (reduce) return null;
  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.fill}
      onLayout={(e) => {
        setWidth(e.nativeEvent.layout.width);
        setHeight(e.nativeEvent.layout.height);
      }}
    >
      {width ? pieces.map((p, i) => <Bit key={i} piece={p} t={t} width={width} height={height} />) : null}
    </View>
  );
}

function Bit({ piece, t, width, height }: { piece: Piece; t: SharedValue<number>; width: number; height: number }) {
  const style = useAnimatedStyle(() => {
    // Each piece starts a little later than the one before, rises, then falls with gravity and fades out.
    const p = Math.min(1, Math.max(0, (t.get() - piece.delay) / (1 - piece.delay)));
    const y = height * 0.75 - piece.up * 2 * p + piece.up * 1.6 * p * p;
    return {
      opacity: p === 0 ? 0 : 1 - p * p * p,
      transform: [{ translateX: piece.x * width + piece.dx * p }, { translateY: y }, { rotate: `${piece.turn * p}deg` }],
    };
  });
  return <Animated.View style={[styles.bit, piece.wide ? styles.wide : styles.tall, { backgroundColor: piece.color }, style]} />;
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' },
  bit: { position: 'absolute', top: 0, left: 0, borderRadius: 1 },
  wide: { width: space[12] - space[4], height: space[4] },
  tall: { width: space[4] + 2, height: space[8] + 2 },
});
