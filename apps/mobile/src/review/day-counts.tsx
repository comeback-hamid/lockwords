import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { Text } from '@/components/app-text';
import { PlantStage } from '@/components/plant-stage';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { useT } from '@/i18n';
import { colors, green, sky, space, type } from '@/theme/theme';

// Build 12 feedback, item 96 (Hamid, 2026-12-09; docs/product.md 7.0): the end of the day shows two things, big: the
// words planted today (new words) and the words watered today (reviewed). A big seed with a big number and a small
// "planted" under it; a big watering can with a big number and a small "watered". A side with nothing is left out:
// the screen never shows a 0. With nothing at all, nothing is drawn.
// It is lively: each side pops in, its number counts up, the seed hops and the can tips and pours a few drops. Then it
// rests (battery, and test tools wait for a still screen). Reduce Motion: the end state at once.
const ICON = 96;
const CAN = 72; // the can inside its circle
const POP_MS = 220; // the second side comes this long after the first
const COUNT_MS = 700;
const COUNT_STEPS = 14;
const POURS = 3;
const animate = process.env.NODE_ENV !== 'test'; // Jest sees the end state at once

export type DayNumbers = { planted: number; watered: number };
// The sides to show, in order. Pure, for tests.
export function daySides({ planted, watered }: DayNumbers): ('planted' | 'watered')[] {
  return [...(planted > 0 ? (['planted'] as const) : []), ...(watered > 0 ? (['watered'] as const) : [])];
}

export function DayCounts({ planted, watered }: DayNumbers) {
  const t = useT();
  const sides = daySides({ planted, watered });
  if (!sides.length) return null;
  const spoken = sides.map((side) => (side === 'planted' ? `${planted} ${t('review.roundCard.planted', { count: planted })}` : `${watered} ${t('review.roundCard.watered', { count: watered })}`)).join('. ');
  return (
    <View testID="day-counts" accessible accessibilityLabel={planted > 0 ? `${spoken}. ${t('review.roundCard.seedsLine')}` : spoken}>
      <View style={styles.row}>
      {sides.map((side, i) => (
        <Side key={side} side={side} count={side === 'planted' ? planted : watered} label={t(side === 'planted' ? 'review.roundCard.planted' : 'review.roundCard.watered', { count: side === 'planted' ? planted : watered })} order={i} />
      ))}
      </View>
      {/* SRS and growth (Hamid, 2026-12-09): the day's seeds do not grow today. Kai says when they will. */}
      {planted > 0 ? (
        <Text testID="day-seeds-line" style={[type.callout, styles.seeds]}>
          {t('review.roundCard.seedsLine')}
        </Text>
      ) : null}
    </View>
  );
}

function Side({ side, count, label, order }: { side: 'planted' | 'watered'; count: number; label: string; order: number }) {
  const still = useReduceMotion() || !animate;
  const [n, setN] = useState(still ? count : 0);
  const pop = useSharedValue(still ? 1 : 0);
  const move = useSharedValue(0); // the seed's hop, the can's tip: 0 = at rest
  useEffect(() => {
    if (still) return;
    const wait = order * POP_MS;
    pop.set(withDelay(wait, withSpring(1, { damping: 12, stiffness: 150 })));
    const turn = withSequence(withTiming(1, { duration: 380, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 380, easing: Easing.inOut(Easing.quad) }));
    move.set(withDelay(wait + 350, withRepeat(turn, POURS)));
    // The number counts up from 0 while its side pops in.
    let step = 0;
    let tick: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      tick = setInterval(() => {
        step++;
        setN(Math.round((count * step) / COUNT_STEPS));
        if (step >= COUNT_STEPS) clearInterval(tick);
      }, COUNT_MS / COUNT_STEPS);
    }, wait);
    return () => {
      clearTimeout(start);
      if (tick) clearInterval(tick);
    };
  }, [still, count, order, pop, move]);
  const popStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.get() * 2), transform: [{ scale: 0.4 + 0.6 * pop.get() }] }));
  const iconStyle = useAnimatedStyle(() => (side === 'planted' ? { transform: [{ translateY: -10 * move.get() }, { scale: 1 + 0.06 * move.get() }] } : { transform: [{ rotate: `${-22 * move.get()}deg` }] }));
  return (
    <Animated.View testID={`day-${side}`} style={[styles.side, popStyle]}>
      <View style={styles.icon}>
        <Animated.View style={iconStyle}>{side === 'planted' ? <PlantStage stage={0} size={ICON} hidden testID="day-seed" /> : <WateringCan />}</Animated.View>
        {side === 'watered' ? <Drops move={move} /> : null}
      </View>
      <Text testID={`day-${side}-count`} style={[type.display, styles.number]}>
        {still ? count : n}
      </Text>
      <Text style={[type.callout, styles.label]}>{label}</Text>
    </Animated.View>
  );
}

// The watering can (drawn here; Figma V3 "Day end"): a blue can with a green rim, handle and rose, its spout to the
// left (toward the seed), on the same cream circle as the seed.
function WateringCan() {
  return (
    <View testID="day-can" style={styles.circle}>
      <Svg width={CAN} height={CAN} viewBox="0 0 64 64">
        {/* handle */}
        <Path d="M51 31c11-1 11 16-2 17" stroke={green.forest} strokeWidth={4} strokeLinecap="round" fill="none" />
        {/* spout, then its rose */}
        <Path d="M28 37 12.5 21 8.5 25 29 47Z" fill={sky.drop} />
        <Path d="M5.5 28 16 17.5" stroke={green.forest} strokeWidth={5} strokeLinecap="round" />
        {/* body and rim */}
        <Path d="M26 26h26l-2.5 23a4 4 0 0 1-4 3.5h-13a4 4 0 0 1-4-3.5Z" fill={sky.drop} />
        <Path d="M24.5 26h29" stroke={green.forest} strokeWidth={4} strokeLinecap="round" />
        <Path d="M33 33.5v12" stroke={colors.white} strokeWidth={2.5} strokeLinecap="round" opacity={0.8} />
      </Svg>
    </View>
  );
}

// Three drops fall from the rose while the can is tipped.
function Drops({ move }: { move: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: move.get() > 0.35 ? 1 : 0, transform: [{ translateY: 14 * move.get() }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.drops, style]}>
      <Svg width={28} height={24} viewBox="0 0 28 24">
        <Circle cx={5} cy={6} r={2.6} fill={sky.drop} />
        <Circle cx={14} cy={13} r={2.6} fill={sky.drop} />
        <Circle cx={22} cy={5} r={2.2} fill={sky.drop} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: space[32], marginTop: space[16] },
  side: { alignItems: 'center', minWidth: 120 },
  seeds: { color: colors.text2, textAlign: 'center', marginTop: space[16], paddingHorizontal: space[24] },
  icon: { width: ICON, height: ICON, marginBottom: space[4] },
  circle: { width: ICON, height: ICON, borderRadius: ICON / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.plantCircle },
  drops: { position: 'absolute', left: -4, top: ICON * 0.52 },
  number: { color: colors.greenText },
  label: { color: colors.text, marginTop: -space[4] },
});
