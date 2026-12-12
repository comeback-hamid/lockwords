import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { useT } from '@/i18n';
import { PlantingSeed, WateringCan } from '@/review/plant-water';
import { colors, space, type } from '@/theme/theme';

// Build 12 feedback, item 96 (Hamid, 2026-12-09; docs/product.md 7.0): the end of the day shows two things, big: the
// words planted today (new words) and the words watered today (reviewed). A big seed with a big number and a small
// "planted" under it; a big water drop with a big number and a small "watered". A side with nothing is left out:
// the screen never shows a 0. With nothing at all, nothing is drawn. Both sides stand side by side; one side stands
// alone in the middle.
// Build 17 feedback, item 127 (Hamid, 2026-12-09): every round card shows its round the same way (it had one small row,
// "3 planted"), and the water is a drop (it was a watering can here). Kai's line about the seeds is only on the
// "All done for today" screen: a round card passes `seedsLine={false}`.
// It is lively: each side pops in and its number counts up. Then it rests (battery, and test tools wait for a still
// screen). Reduce Motion: the end state at once.
// The two pictures move (Hamid, 2026-12-12, he picked them from six): planting is the "not planted yet" mound that
// opens for a seed; watering is the watering can again, tipping over a sprout (src/review/plant-water.tsx). Each
// plays three times, then stands still: the seed on its ground, the can upright by the sprout.
const ICON = 96;
const PICTURE = 86; // the moving picture inside its cream circle
const PLAY_AFTER_MS = 350; // a picture starts to move once its side has popped in
const POP_MS = 220; // the second side comes this long after the first
const COUNT_MS = 700;
const COUNT_STEPS = 14;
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
  useEffect(() => {
    if (still) return;
    const wait = order * POP_MS;
    pop.set(withDelay(wait, withSpring(1, { damping: 12, stiffness: 150 })));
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
  }, [still, count, order, pop]);
  const popStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.get() * 2), transform: [{ scale: 0.4 + 0.6 * pop.get() }] }));
  return (
    <Animated.View testID={`day-${side}`} style={[styles.side, popStyle]}>
      <View style={styles.circle}>
        {side === 'planted' ? <PlantingSeed size={PICTURE} still={still} delay={order * POP_MS + PLAY_AFTER_MS} testID="day-seed" /> : <WateringCan size={PICTURE} still={still} delay={order * POP_MS + PLAY_AFTER_MS} testID="day-can" />}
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

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: space[32], marginTop: space[16] },
  side: { alignItems: 'center', minWidth: 120 },
  seeds: { color: colors.text2, textAlign: 'center', marginTop: space[16], paddingHorizontal: space[24] },
  circle: { width: ICON, height: ICON, borderRadius: ICON / 2, marginBottom: space[4], alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.plantCircle },
  number: { color: colors.greenText },
  label: { color: colors.text, marginTop: -space[4] },
});
