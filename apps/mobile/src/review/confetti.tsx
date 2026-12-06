import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { confettiColors, space } from '@/theme/theme';

// Round 5, part C (docs/v2/round-5.md; was round 3, part H): a right quick-check answer gets a burst of confetti over
// the whole screen (Figma PR5b), in the six bright theme colors. About 0.8 s, short and fast: it starts at the card's
// answers, flies up and out to the screen's edges and falls. JS only (Reanimated, already in the app): no new native
// package. It never takes a touch, so it never covers a button or slows the next item. Reduce Motion: no confetti.
export const CONFETTI_MS = 800;
const PIECES = 60;
const COLORS = confettiColors;

// One piece: where it starts (0..1 of the width), how far it flies (points), its turn, color and size.
export type Piece = { x: number; dx: number; up: number; turn: number; color: string; wide: boolean; delay: number };
// Pure, for tests: `random` gives numbers in 0..1.
export function makePieces(random: () => number = Math.random, count = PIECES): Piece[] {
  return Array.from({ length: count }, (_, i) => ({
    x: 0.15 + random() * 0.7,
    dx: (random() - 0.5) * 2, // here: how far sideways, as a share of the width (to the screen's edges)
    up: 0.6 + random() * 1.0, // here: how hard it is thrown up, as a share of the height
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
      style={[styles.fill, styles.onTop]}
      onLayout={(e) => {
        setWidth(e.nativeEvent.layout.width);
        setHeight(e.nativeEvent.layout.height);
      }}
    >
      {width ? pieces.map((p, i) => <Bit key={i} piece={p} t={t} width={width} height={height} />) : null}
    </View>
  );
}

const BURST_FROM = 0.6; // where the burst starts, as a share of the screen's height: about the card's answers
const SIDEWAYS = 0.8; // how far a piece can drift, as a share of the width: past both sides of the screen
const GRAVITY = 2.6; // strong enough that every piece comes down past the bottom within the burst

// Where a piece is at `p` (0 to 1 of its flight): thrown up from the answers, it reaches near the top, then falls past the
// bottom while it drifts to a side. Pure, for tests (found on the simulator: the first path stayed around the card).
export function burstPoint(piece: Piece, p: number, width: number, height: number) {
  'worklet';
  const up = piece.up * height;
  return { x: piece.x * width + piece.dx * width * SIDEWAYS * p, y: height * BURST_FROM - up * 2 * p + up * GRAVITY * p * p };
}

function Bit({ piece, t, width, height }: { piece: Piece; t: SharedValue<number>; width: number; height: number }) {
  const style = useAnimatedStyle(() => {
    // Each piece starts a little later than the one before, rises, then falls with gravity and fades out.
    const p = Math.min(1, Math.max(0, (t.get() - piece.delay) / (1 - piece.delay)));
    const at = burstPoint(piece, p, width, height);
    return {
      opacity: p === 0 ? 0 : 1 - p * p * p,
      transform: [{ translateX: at.x }, { translateY: at.y }, { rotate: `${piece.turn * p}deg` }],
    };
  });
  return <Animated.View style={[styles.bit, piece.wide ? styles.wide : styles.tall, { backgroundColor: piece.color }, style]} />;
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' },
  // The cards sit in a stack with their own layers: the confetti falls over them (found on the simulator).
  onTop: { zIndex: 10, elevation: 10 },
  bit: { position: 'absolute', top: 0, left: 0, borderRadius: 1 },
  wide: { width: space[12] - space[4], height: space[4] },
  tall: { width: space[4] + 2, height: space[8] + 2 },
});

// Round 4, part A3 (docs/v2/round-4.md): every round card comes in with confetti from the top of the screen, bigger
// than a right answer's: about 1.5 s. A big celebration (the first round of the day, a streak milestone, every 50 words)
// has more of it. Reduce Motion: none. JS only, like the burst above; it never takes a touch.
export const ROUND_CONFETTI_MS = 1500;
const ROUND_PIECES = 36;
const BIG_PIECES = 90;
export function makeRain(random: () => number = Math.random, count = ROUND_PIECES): Piece[] {
  return Array.from({ length: count }, (_, i) => ({
    x: random(),
    dx: (random() - 0.5) * 120,
    up: 0.6 + random() * 0.4, // here: how far down it falls, as a share of the height
    turn: (random() - 0.5) * 900,
    color: COLORS[i % COLORS.length]!,
    wide: random() > 0.5,
    delay: random() * 0.35,
  }));
}

export function RoundConfetti({ big = false }: { big?: boolean }) {
  const reduce = useReducedMotion();
  const [pieces] = useState(() => makeRain(Math.random, big ? BIG_PIECES : ROUND_PIECES));
  const [size, setSize] = useState({ width: 0, height: 0 });
  const t = useSharedValue(0);
  useEffect(() => {
    if (!reduce) t.set(withTiming(1, { duration: ROUND_CONFETTI_MS, easing: Easing.out(Easing.quad) }));
  }, [reduce, t]);
  if (reduce) return null;
  return (
    <View
      testID={big ? 'round-confetti-big' : 'round-confetti'}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.fill, styles.onTop]}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
    >
      {size.width ? pieces.map((p, i) => <Drop key={i} piece={p} t={t} width={size.width} height={size.height} />) : null}
    </View>
  );
}

function Drop({ piece, t, width, height }: { piece: Piece; t: SharedValue<number>; width: number; height: number }) {
  const style = useAnimatedStyle(() => {
    // Each piece starts a little later, falls from above the top, drifts sideways and fades out at the end.
    const p = Math.min(1, Math.max(0, (t.get() - piece.delay) / (1 - piece.delay)));
    return {
      opacity: p === 0 ? 0 : 1 - p * p * p * p,
      transform: [{ translateX: piece.x * width + piece.dx * p }, { translateY: -space[16] + piece.up * height * p }, { rotate: `${piece.turn * p}deg` }],
    };
  });
  return <Animated.View style={[styles.bit, piece.wide ? styles.wide : styles.tall, { backgroundColor: piece.color }, style]} />;
}
