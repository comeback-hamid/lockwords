import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, cancelAnimation, Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Ellipse, Path, Rect, SvgXml } from 'react-native-svg';

import { Text } from '@/components/app-text';
import { PlantStage } from '@/components/plant-stage';
import { useReduceMotion } from '@/components/use-reduce-motion';
import GARDEN from '@/garden/garden-spec.json';
import { GARDEN_STILLS, gardenPlantSvg, PLANT_FOOT_Y, type GardenSpec } from '@/garden/still';
import { useT, type TextKey } from '@/i18n';
import { colors, green, ochre, sky, space, terra, type } from '@/theme/theme';

// Intro card 4, "Words grow like plants" (Hamid, 2026-12-12). A seed drops into a pot ("you learn a word"); then on
// day 1, day 3, 1 week and 1 month the sun comes out, the can pours, and the plant grows one stage; at the end the
// word stays in the mind. The six stages and their times stay in a row under the pot, the story's stage lit.
// It plays once when the card shows (test tools and the battery want a still screen), and again on a tap.
// Reduce Motion: the end of the story, still. Every line is an app text (src/i18n), so it is in the learner's language.

const LINES: TextKey[] = ['onboarding.intro.grow.seed', 'onboarding.intro.grow.dayOne', 'onboarding.intro.grow.dayThree', 'onboarding.intro.grow.week', 'onboarding.intro.grow.month', 'onboarding.intro.grow.mastered'];
export const PLANT_TIMES: TextKey[] = ['onboarding.intro.time.new', 'onboarding.intro.time.day', 'onboarding.intro.time.threeDays', 'onboarding.intro.time.week', 'onboarding.intro.time.month', 'onboarding.intro.time.mastered'];
const LAST = LINES.length - 1;

// How long each step stays before the next (the last one stays). In a watering step the plant grows after WATER_MS.
export const STEP_MS = [2000, 2600, 2600, 2600, 2600] as const;
const WATER_MS = 1500;
const DROP_MS = 520;

// The scene: a 220 × 150 box, drawn in points (no scaling).
const W = 250;
const H = 172;
const MID = W / 2;
const SOIL_Y = 120; // the top of the soil in the pot
const PLANT = 128; // the 2.2 garden plant without its pot (64 × 64 box; its foot sits at 40.65 of 64)
const PLANT_TOP = SOIL_Y - (PLANT * PLANT_FOOT_Y) / 64;
// The 2.2 plant of each stage (1–5), drawn once: the story's own pot holds it (b20, "only the 2.2 art").
const PLANT_SVG = GARDEN_STILLS.map((id) => gardenPlantSvg(GARDEN as unknown as GardenSpec, id));
const SEED_FALL = 104;
const CAN_X = 178;
const CAN_Y = 14;

export function GrowStory({ active }: { active: boolean }) {
  const t = useT();
  const still = useReduceMotion();
  const [played, setStep] = useState(0);
  const [plantShown, setGrown] = useState(0); // the stage the plant shows: it lags behind `step` while the water falls
  const [run, setRun] = useState(0); // a tap plays it again
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  useEffect(() => {
    clear();
    const at = (ms: number, act: () => void) => timers.current.push(setTimeout(act, ms));
    // Reduce Motion: the end, still. Otherwise the story starts from the seed, and plays while the card shows.
    at(0, () => {
      setStep(0);
      setGrown(0);
    });
    if (!still && active) {
      let end = 0;
      STEP_MS.forEach((ms, i) => {
        end += ms;
        const next = i + 1;
        at(end, () => setStep(next));
        // The last step has no water: the bloom comes at once.
        at(next === LAST ? end : end + WATER_MS, () => setGrown(next));
      });
    }
    return clear;
  }, [active, still, run]);

  // Reduce Motion shows the end at once.
  const step = still ? LAST : played;
  const grown = still ? LAST : plantShown;
  const replay = useCallback(() => {
    setStep(0);
    setGrown(0);
    setRun((n) => n + 1);
  }, []);
  const watering = step > 0 && step < LAST && grown < step;

  return (
    <View testID="intro-plants" style={styles.root} accessible accessibilityLabel={t('onboarding.intro.plantsSpoken')}>
      <Text testID="grow-caption" style={[type.bodyStrong, styles.caption]} numberOfLines={2}>
        {t(LINES[step]!)}
      </Text>
      <Pressable testID="grow-scene" onPress={replay} style={styles.scene}>
        <Scene step={step} grown={grown} watering={watering} still={still} />
      </Pressable>
      <View style={styles.row}>
        {PLANT_TIMES.map((key, stage) => {
          const lit = stage === step;
          return (
            <View key={key} style={[styles.rowPlant, !lit && styles.dim]}>
              <PlantStage testID="intro-plant" stage={stage} size={ROW_PLANT} hidden />
              <Text testID="intro-plant-time" accessibilityState={{ selected: lit }} style={[lit ? type.tabActive : type.tab, styles.time, lit && styles.timeLit]}>
                {t(key)}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Scene({ step, grown, watering, still }: { step: number; grown: number; watering: boolean; still: boolean }) {
  const seed = useSharedValue(still ? 1 : 0); // 0 = in the air, 1 = in the soil
  const sun = useSharedValue(still ? 1 : 0);
  const can = useSharedValue(0); // 0 = resting, 1 = tipped
  const pour = useSharedValue(0); // runs 0 to 1 over and over while the can pours
  const grow = useSharedValue(1);

  // The seed drops at the start of the story.
  useEffect(() => {
    if (still) return seed.set(1);
    if (step === 0) {
      seed.set(0);
      seed.set(withDelay(250, withTiming(1, { duration: 900, easing: Easing.bounce })));
    }
  }, [step, still, seed]);

  // Sun and water on every watering step; the sun stays out from day 1.
  useEffect(() => {
    if (still) return;
    if (step === 0) sun.set(withTiming(0, { duration: 200 }));
    else sun.set(withTiming(1, { duration: 450 }));
    if (watering) {
      can.set(withSequence(withTiming(1, { duration: 300 }), withDelay(WATER_MS - 550, withTiming(0, { duration: 250 }))));
      pour.set(0);
      pour.set(withDelay(250, withRepeat(withTiming(1, { duration: DROP_MS, easing: Easing.in(Easing.quad) }), 2, false)));
    }
    return () => cancelAnimation(pour);
  }, [step, watering, still, sun, can, pour]);

  // The plant pops up a little each time it grows.
  useEffect(() => {
    if (still || grown === 0) return grow.set(1);
    grow.set(0);
    grow.set(withTiming(1, { duration: 600, easing: Easing.out(Easing.back(2)) }));
  }, [grown, still, grow]);

  const seedStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (seed.get() - 1) * SEED_FALL }], opacity: interpolate(seed.get(), [0, 0.15], [0, 1], 'clamp') }));
  const sunStyle = useAnimatedStyle(() => ({ opacity: sun.get(), transform: [{ scale: 0.6 + 0.4 * sun.get() }] }));
  const canStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-32 * can.get()}deg` }] }));
  const plantStyle = useAnimatedStyle(() => ({ opacity: 0.4 + 0.6 * grow.get(), transform: [{ translateY: (1 - grow.get()) * 10 }, { scale: 0.82 + 0.18 * grow.get() }] }));

  return (
    <View style={styles.box}>
      <Animated.View testID="grow-sun" style={[styles.sun, sunStyle]} pointerEvents="none">
        <View style={styles.sunGlow} />
        <View style={styles.sunDisc} />
      </Animated.View>

      {watering ? (
        <>
          <Animated.View testID="grow-can" style={[styles.can, canStyle]} pointerEvents="none">
            <Svg width={52} height={40} viewBox="0 0 52 40">
              <Path d="M2 10 L16 18" stroke={green.leaf} strokeWidth={4} strokeLinecap="round" />
              <Rect x={14} y={12} width={28} height={24} rx={6} fill={green.leaf} />
              <Path d="M24 12 C24 2, 42 2, 42 12" stroke={green.leaf} strokeWidth={4} fill="none" />
            </Svg>
          </Animated.View>
          {[0, 1, 2].map((i) => (
            <Drop key={i} index={i} pour={pour} />
          ))}
        </>
      ) : null}

      {grown === 0 ? (
        <Animated.View testID="grow-seed" style={[styles.seed, seedStyle]} pointerEvents="none">
          <Svg width={14} height={10} viewBox="0 0 14 10">
            <Ellipse cx={7} cy={5} rx={6} ry={4} fill={ochre.ochre} />
            <Ellipse cx={5.5} cy={3.8} rx={2.2} ry={1.2} fill={colors.gardenShine} />
          </Svg>
        </Animated.View>
      ) : (
        <Animated.View testID="grow-plant" accessibilityHint={String(grown)} style={[styles.plant, plantStyle]} pointerEvents="none">
          <SvgXml testID={`grow-plant-art-${GARDEN_STILLS[grown + 1]}`} xml={PLANT_SVG[grown + 1]!} width={PLANT} height={PLANT} />
        </Animated.View>
      )}
      {grown === 0 ? <View testID="grow-plant" accessibilityHint="0" /> : null}

      {/* The pot's front, over the foot of the plant. */}
      <Svg style={StyleSheet.absoluteFill} width={W} height={H} pointerEvents="none">
        <Ellipse cx={MID} cy={SOIL_Y + 2} rx={40} ry={5} fill={colors.gardenSoil} />
        {/* The same pot as Kai's: a round rim, a body that narrows, a darker right side, a soft shadow under it. */}
        <Ellipse cx={MID} cy={H - 3} rx={40} ry={3} fill={terra.deep} opacity={0.25} />
        <Path d={`M${MID - 38} ${SOIL_Y + 10} L${MID + 38} ${SOIL_Y + 10} L${MID + 30} ${H - 8} Q${MID + 29} ${H - 4} ${MID + 25} ${H - 4} L${MID - 25} ${H - 4} Q${MID - 29} ${H - 4} ${MID - 30} ${H - 8} Z`} fill={terra.terracotta} />
        <Path d={`M${MID + 14} ${SOIL_Y + 10} L${MID + 38} ${SOIL_Y + 10} L${MID + 30} ${H - 8} Q${MID + 29} ${H - 4} ${MID + 25} ${H - 4} L${MID + 8} ${H - 4} Q${MID + 18} ${H - 24} ${MID + 14} ${SOIL_Y + 10} Z`} fill={terra.deep} />
        <Rect x={MID - 44} y={SOIL_Y - 2} width={88} height={14} rx={7} fill={terra.terracotta} />
        <Rect x={MID + 18} y={SOIL_Y - 2} width={26} height={14} rx={7} fill={terra.deep} opacity={0.55} />
        <Path d={`M${MID} ${H - 16} L${MID} ${H - 26} M${MID} ${H - 22} Q${MID - 7} ${H - 30} ${MID - 11} ${H - 26} M${MID} ${H - 24} Q${MID + 6} ${H - 32} ${MID + 11} ${H - 28}`} stroke={terra.soft} strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.7} />
      </Svg>
    </View>
  );
}

// A drop leaves the can's spout and falls into the pot. Each drop starts a little after the one before.
function Drop({ index, pour }: { index: number; pour: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const p = (pour.get() + index / 3) % 1;
    return {
      opacity: pour.get() === 0 ? 0 : interpolate(p, [0, 0.1, 0.85, 1], [0, 1, 1, 0]),
      transform: [{ translateX: -p * 26 }, { translateY: p * 62 }],
    };
  });
  return (
    <Animated.View style={[styles.dropAt, style]} pointerEvents="none">
      <View style={styles.drop} />
    </Animated.View>
  );
}

const ROW_PLANT = 32;
const SUN = 34;
const DROP = 8;

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: space[12], paddingVertical: space[16], paddingHorizontal: space[8] },
  caption: { color: colors.text, textAlign: 'center', minHeight: 2 * type.bodyStrong.lineHeight, paddingHorizontal: space[8] },
  scene: { width: W, height: H },
  box: { width: W, height: H },
  sun: { position: 'absolute', left: 18, top: 6, width: SUN * 1.8, height: SUN * 1.8, alignItems: 'center', justifyContent: 'center' },
  sunGlow: { position: 'absolute', width: SUN * 1.8, height: SUN * 1.8, borderRadius: SUN, backgroundColor: ochre.butter, opacity: 0.7 },
  sunDisc: { width: SUN, height: SUN, borderRadius: SUN / 2, backgroundColor: ochre.ochre },
  can: { position: 'absolute', left: CAN_X, top: CAN_Y, width: 52, height: 40 },
  dropAt: { position: 'absolute', left: CAN_X - 2, top: CAN_Y + 18 },
  drop: { width: DROP, height: DROP, borderTopLeftRadius: 0, borderTopRightRadius: DROP, borderBottomLeftRadius: DROP, borderBottomRightRadius: DROP, transform: [{ rotate: '45deg' }], backgroundColor: sky.drop },
  seed: { position: 'absolute', left: MID - 7, top: SOIL_Y - 8 },
  plant: { position: 'absolute', left: MID - PLANT / 2, top: PLANT_TOP, width: PLANT, height: PLANT },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch' },
  rowPlant: { flex: 1, alignItems: 'center', gap: space[4] },
  dim: { opacity: 0.45 },
  time: { color: colors.text2, textAlign: 'center', minHeight: 2 * type.tab.lineHeight },
  timeLit: { color: colors.text },
});
