import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import { PlantStage } from '@/components/plant-stage';
import { GardenPlay, PLANTING, WATERING, WATERING_SPEED } from '@/garden/garden-play';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { useT } from '@/i18n';
import { colors, space, type } from '@/theme/theme';

// Build 12 feedback, item 96 (Hamid, 2026-12-09; docs/product.md 7.0): the end of the day shows two things, big: the
// words planted today (new words) and the words watered today (reviewed). A big seed with a big number and a small
// "planted" under it; a big water drop with a big number and a small "watered". A side with nothing is left out:
// the screen never shows a 0. With nothing at all, nothing is drawn. Both sides stand side by side; one side stands
// alone in the middle.
// Build 17 feedback, item 127 (Hamid, 2026-12-09): every round card shows its round the same way (it had one small row,
// "3 planted"), and the water is a drop (it was a watering can here). Kai's line about the seeds is only on the
// "All done for today" screen: a round card passes `seedsLine={false}`.
// It is lively: each side pops in and its number counts up. Since b20 (Hamid, 2026-12-12: "only the 2.2 animations,
// everywhere") the pictures are the 2.2 word garden at 96 pt: "planted" plays the `plant` clip (the empty pot gets its
// seed), "watered" the sprout's `water` clip, each once, then its still. No other seed, drop or watering can.
// Reduce Motion: the end state at once (the seed and the sprout stills).
const ICON = 96;
const POP_MS = 220; // the second side comes this long after the first
const COUNT_MS = 700;
const COUNT_STEPS = 14;
const animate = process.env.NODE_ENV !== 'test'; // Jest sees the end state at once

let shown = 0; // makes each showing's event its own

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
  // One event per side per showing: the clip plays once when the side shows (WordPlant never replays an id).
  const [event] = useState(() => ({ id: `day-${side}:${++shown}`, action: side === 'planted' ? ('plant' as const) : ('water' as const), from: side === 'planted' ? ('empty' as const) : 1 }));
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
      <View style={styles.icon}>
        {side === 'planted' ? <PlantStage stage={0} event={event} size={ICON} hidden testID="day-seed" /> : <PlantStage stage={1} event={event} size={ICON} hidden testID="day-sprout" />}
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
  icon: { width: ICON, height: ICON, marginBottom: space[4] },
  number: { color: colors.greenText },
  label: { color: colors.text, marginTop: -space[4] },
  totals: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: space[24], marginTop: space[8] },
  total: { alignItems: 'center', minWidth: 120 },
  totalNumber: { marginTop: space[8] },
  totalLabel: { color: colors.text2 },
});

// "See you tomorrow" (Hamid, 2026-12-14; Figma E4, 6150:4142): the day's two numbers, small. A small picture, the
// number at 32 pt, and "words planted" / "words watered" under it. Planted: the empty pot gets its seed (it showed the
// empty pot for good in build 25). Watered: the small watering film (water once, then the seed grows to the flower).
// Each picture plays once, then rests (the seed, the flower): `GardenPlay` swaps in the still when the film is over, so
// a film that never ran still ends on the right picture. A side with nothing is left out; the screen never shows a 0.
const SMALL = 72;
export function DayTotals({ planted, watered }: DayNumbers) {
  const t = useT();
  const sides = daySides({ planted, watered });
  if (!sides.length) return null;
  const rows = sides.map((side) => {
    const count = side === 'planted' ? planted : watered;
    return { side, count, label: t(side === 'planted' ? 'review.done.planted' : 'review.done.watered', { count }) };
  });
  return (
    <View testID="day-counts" accessible accessibilityLabel={rows.map((r) => `${r.count} ${r.label}`).join('. ')}>
      <View testID="day-row" style={styles.totals}>
        {rows.map(({ side, count, label }) => (
          <View key={side} testID={`day-${side}`} style={styles.total}>
            {side === 'planted' ? <GardenPlay testID="day-seed" clips={PLANTING} size={SMALL} /> : <GardenPlay testID="day-water" clips={WATERING} speed={WATERING_SPEED} size={SMALL} />}
            <Text testID={`day-${side}-count`} style={[type.number, styles.number, styles.totalNumber]}>
              {count}
            </Text>
            <Text testID={`day-${side}-label`} style={[type.callout, styles.totalLabel]}>
              {label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// The server's numbers of today (an older server sends none: then nothing is shown).
export function dayNumbers(today: { planted?: number; watered?: number } | null | undefined): DayNumbers | null {
  return today && today.planted != null && today.watered != null ? { planted: today.planted, watered: today.watered } : null;
}
