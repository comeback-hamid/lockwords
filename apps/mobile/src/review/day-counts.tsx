import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/components/app-text';
import { PlantStage } from '@/components/plant-stage';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { useT } from '@/i18n';
import { colors, sky, space, type } from '@/theme/theme';

// Build 12 feedback, item 96 (Hamid, 2026-12-09; docs/product.md 7.0): the end of the day shows two things, big: the
// words planted today (new words) and the words watered today (reviewed). A big seed with a big number and a small
// "planted" under it; a big water drop with a big number and a small "watered". A side with nothing is left out:
// the screen never shows a 0. With nothing at all, nothing is drawn. Both sides stand side by side; one side stands
// alone in the middle.
// Build 17 feedback, item 127 (Hamid, 2026-12-09): every round card shows its round the same way (it had one small row,
// "3 planted"), and the water is a drop (it was a watering can here). Kai's line about the seeds is only on the
// "All done for today" screen: a round card passes `seedsLine={false}`.
// It is lively: each side pops in, its number counts up, the seed hops and the drop falls a little, three times. Then
// it rests (battery, and test tools wait for a still screen). Reduce Motion: the end state at once.
const ICON = 96;
const DROP = 60; // the drop inside its circle
const POP_MS = 220; // the second side comes this long after the first
const COUNT_MS = 700;
const COUNT_STEPS = 14;
const HOPS = 3;
const animate = process.env.NODE_ENV !== 'test'; // Jest sees the end state at once

export type DayNumbers = { planted: number; watered: number };
// The sides to show, in order. Pure, for tests.
export function daySides({ planted, watered }: DayNumbers): ('planted' | 'watered')[] {
  return [...(planted > 0 ? (['planted'] as const) : []), ...(watered > 0 ? (['watered'] as const) : [])];
}

export function DayCounts({ planted, watered, seedsLine = true }: DayNumbers & { seedsLine?: boolean }) {
  const t = useT();
  const sides = daySides({ planted, watered });
  if (!sides.length) return null;
  const spoken = sides.map((side) => (side === 'planted' ? `${planted} ${t('review.roundCard.planted', { count: planted })}` : `${watered} ${t('review.roundCard.watered', { count: watered })}`)).join('. ');
  const seeds = seedsLine && planted > 0;
  return (
    <View testID="day-counts" accessible accessibilityLabel={seeds ? `${spoken}. ${t('review.roundCard.seedsLine')}` : spoken}>
      <View testID="day-row" style={styles.row}>
        {sides.map((side, i) => (
          <Side key={side} side={side} count={side === 'planted' ? planted : watered} label={t(side === 'planted' ? 'review.roundCard.planted' : 'review.roundCard.watered', { count: side === 'planted' ? planted : watered })} order={i} />
        ))}
      </View>
      {/* SRS and growth (Hamid, 2026-12-09): the day's seeds do not grow today. Kai says when they will. */}
      {seeds ? (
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
  const move = useSharedValue(0); // the seed's hop, the drop's fall: 0 = at rest
  useEffect(() => {
    if (still) return;
    const wait = order * POP_MS;
    pop.set(withDelay(wait, withSpring(1, { damping: 12, stiffness: 150 })));
    const turn = withSequence(withTiming(1, { duration: 380, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 380, easing: Easing.inOut(Easing.quad) }));
    move.set(withDelay(wait + 350, withRepeat(turn, HOPS)));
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
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (side === 'planted' ? -10 : 8) * move.get() }, { scale: 1 + 0.06 * move.get() }] }));
  return (
    <Animated.View testID={`day-${side}`} style={[styles.side, popStyle]}>
      <View style={styles.icon}>
        <Animated.View style={iconStyle}>{side === 'planted' ? <PlantStage stage={0} size={ICON} hidden testID="day-seed" /> : <Drop />}</Animated.View>
      </View>
      <Text testID={`day-${side}-count`} style={[type.display, styles.number]}>
        {still ? count : n}
      </Text>
      <Text testID={`day-${side}-label`} style={[type.callout, styles.label]}>
        {label}
      </Text>
    </Animated.View>
  );
}

// The water drop of "N watered" (Figma RC's drop, big), on the same cream circle as the seed.
function Drop() {
  return (
    <View testID="day-drop" style={styles.circle} accessibilityElementsHidden importantForAccessibility="no">
      <Svg width={DROP} height={DROP} viewBox="0 0 24 24">
        <Path d="M12 2.5C9 7 5.5 10.8 5.5 15a6.5 6.5 0 0 0 13 0c0-4.2-3.5-8-6.5-12.5Z" fill={sky.drop} />
        <Path d="M9.2 14.2c-.4 1.6.3 3.2 1.6 3.9" stroke={colors.white} strokeWidth={1.6} strokeLinecap="round" fill="none" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: space[32], marginTop: space[16] },
  side: { alignItems: 'center', minWidth: 120 },
  seeds: { color: colors.text2, textAlign: 'center', marginTop: space[16], paddingHorizontal: space[24] },
  icon: { width: ICON, height: ICON, marginBottom: space[4] },
  circle: { width: ICON, height: ICON, borderRadius: ICON / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.plantCircle },
  number: { color: colors.greenText },
  label: { color: colors.text, marginTop: -space[4] },
});
