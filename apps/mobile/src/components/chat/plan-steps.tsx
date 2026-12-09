import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import type { PlanStatus } from '@/api/client';
import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { useRowSide } from '@/components/row-side';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { useT, type TextKey } from '@/i18n';
import { colors, green, radius, space, type } from '@/theme/theme';

const LIGHT_MS = 1400; // one pass of the light along the bar
const LIGHT_WIDTH = 0.35; // of the filled part
const MARK = 22; // Figma O10e step marks
const BAR = 8;

type StepKey = PlanStatus['steps'][number]['key'];
const LABEL: Record<StepKey, TextKey> = {
  pick: 'onboarding.plan.stepPick',
  tailor: 'onboarding.plan.stepTailor',
  check: 'onboarding.plan.stepCheck',
  level: 'onboarding.plan.stepLevel', // round 3: the level check of the first deck (docs/v2/round-3.md part A)
  first_deck: 'onboarding.plan.stepFirstDeck',
  pictures: 'onboarding.plan.stepPictures',
};

// Figma O10e "Making your plan": a box in the chat with the server's steps. A done step has a green disc with a check,
// the step being worked on a green ring with a dot, the rest an empty ring. The bar under them fills with the done steps.
export function PlanSteps({ steps }: { steps: PlanStatus['steps'] }) {
  const t = useT();
  const side = useRowSide();
  const done = steps.filter((s) => s.done).length;
  const current = steps.findIndex((s) => !s.done);
  return (
    <View testID="plan-steps" style={styles.box} accessible accessibilityLabel={t('onboarding.plan.makingSpoken', { done, total: steps.length })}>
      <Text style={[type.label, styles.muted]}>{t('onboarding.plan.making')}</Text>
      {steps.map((step, i) => (
        <View key={step.key} testID={step.done ? 'plan-step-done' : 'plan-step'} style={[styles.row, side.row]}>
          <Mark state={step.done ? 'done' : i === current ? 'now' : 'later'} />
          <Text style={[i === current ? type.smallStrong : type.small, step.done || i === current ? styles.ink : styles.muted, styles.label, side.text]}>{t(LABEL[step.key])}</Text>
        </View>
      ))}
      <View style={styles.bar}>
        <View testID="plan-steps-bar" style={[styles.fill, { width: `${steps.length ? Math.round((done / steps.length) * 100) : 0}%` }]}>
          {current >= 0 ? <MovingLight /> : null}
        </View>
      </View>
    </View>
  );
}

function Mark({ state }: { state: 'done' | 'now' | 'later' }) {
  if (state === 'done')
    return (
      <View testID="plan-mark-done" style={[styles.mark, styles.markDone]}>
        <Icon name="check" color={colors.white} />
      </View>
    );
  if (state === 'now')
    return (
      <View testID="plan-mark-now" style={[styles.mark, styles.markNow]}>
        <View testID="plan-mark-now-dot" style={styles.markDot} />
      </View>
    );
  return <View testID="plan-mark-later" style={[styles.mark, styles.markLater]} />;
}

// V3 (Figma O10e, Hamid 2026-12-08): while a step waits, a soft light moves along the filled bar, so it feels alive.
// Reduce Motion: the light stands still.
function MovingLight() {
  const still = useReduceMotion();
  const at = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    at.set(withRepeat(withTiming(1, { duration: LIGHT_MS, easing: Easing.inOut(Easing.quad) }), -1, false));
    return () => cancelAnimation(at);
  }, [at, still]);
  const move = useAnimatedStyle(() => ({ left: `${-LIGHT_WIDTH * 100 + at.get() * (100 + LIGHT_WIDTH * 100)}%` }));
  return <Animated.View testID="plan-steps-light" pointerEvents="none" style={[styles.light, move]} />;
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', gap: space[12], padding: space[16], borderRadius: radius.sheet, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: MARK, height: MARK, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  markDone: { backgroundColor: colors.button },
  markNow: { borderWidth: 1.5, borderColor: colors.button },
  markDot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: colors.button },
  markLater: { borderWidth: 1.5, borderColor: colors.line },
  label: { flex: 1 }, // next to its dot (`useRowSide`)
  ink: { color: colors.text },
  muted: { color: colors.muted },
  bar: { height: BAR, borderRadius: radius.pill, backgroundColor: colors.chip, overflow: 'hidden' },
  fill: { height: BAR, borderRadius: radius.pill, backgroundColor: green.leaf, overflow: 'hidden' },
  light: { position: 'absolute', top: 0, bottom: 0, width: `${LIGHT_WIDTH * 100}%`, borderRadius: radius.pill, backgroundColor: colors.surface, opacity: 0.45 },
});
