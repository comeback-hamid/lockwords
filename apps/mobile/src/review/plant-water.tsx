import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { colors, green, plant, sky } from '@/theme/theme';

// Planting and watering, moving (Hamid, 2026-12-12; he picked "P2 + W2" from
// research/lockscreen-words/plant-water-animations). Both are made from the app's own drawings: the plant stages'
// ground, seed and sprout (assets/v3-src), the "not planted yet" mound (plant-stage.tsx) and the watering can and
// drop of the round card.
//   PlantingSeed: the mound opens, a seed drops in and stays. It is the real step of a new word: mound, then seed.
//   WateringCan:  the can tips over a sprout, drops fall, the sprout sways and perks up.
// Each part is its own layer over the same frame, moved with Reanimated (a transform on a View, so the phone and the
// browser act the same). A loop plays `LOOPS` times, then the picture rests (battery, and test tools wait for a
// still screen). `still` (Reduce Motion, Jest): the resting picture at once.
export const LOOPS = 3;
const PLANT_MS = 2400;
const WATER_MS = 2400;
const SHADOW = { dy: 1.28, opacity: 0.14 } as const; // the plant pictures' soft shadow, as a second shape just under

const GROUND = 'M25.6 49.76C36.2 49.76 44.8 47.18 44.8 44C44.8 40.82 36.2 38.24 25.6 38.24C15 38.24 6.4 40.82 6.4 44C6.4 47.18 15 49.76 25.6 49.76Z';
const SEED = 'M25.6 43.36C30.02 43.36 33.6 40.78 33.6 37.6C33.6 34.42 30.02 31.84 25.6 31.84C21.18 31.84 17.6 34.42 17.6 37.6C17.6 40.78 21.18 43.36 25.6 43.36Z';
const MOUND = 'M11.6 44.2C12.4 37.6 18.4 32.6 25.8 32.6C33.2 32.6 39.2 37.6 40 44.2C40 45.9 33.6 47.3 25.8 47.3C18 47.3 11.6 45.9 11.6 44.2Z';
const MOUND_LIGHT = 'M17.2 39.4C18.9 36.5 22.3 34.9 25.9 35C23.2 36 21 37.9 19.8 40.4C19.2 41.4 16.6 40.6 17.2 39.4Z';
const STEM = 'M24.32 43.2C24 38.4 24.8 30.4 26.24 25.6L28.48 26.08C27.2 30.4 26.56 38.4 26.88 43.2H24.32Z';
const LEAF_LEFT = 'M26.24 27.2C21.12 22.08 16 22.08 13.44 24C16 29.12 21.12 29.76 26.24 27.2Z';
const LEAF_RIGHT = 'M27.2 26.4C32.32 20.8 37.44 20.16 40 22.08C38.72 26.56 33.6 29.12 27.2 26.4Z';
const DROP = 'M12 2.5C9 7 5.5 10.8 5.5 15a6.5 6.5 0 0 0 13 0c0-4.2-3.5-8-6.5-12.5Z';

type Props = { size: number; still?: boolean; delay?: number; testID?: string };
type Box = { x: number; y: number; w: number }; // the square part of the drawing a layer shows
const viewBox = (b: Box) => `${b.x} ${b.y} ${b.w} ${b.w}`;
// A point of the drawing, in points of the layer: where a part turns or is pressed flat.
const at = (b: Box, size: number, x: number, y: number) => [((x - b.x) / b.w) * size, ((y - b.y) / b.w) * size, 0];

function Shadowed({ d, fill }: { d: string; fill: string }) {
  return (
    <>
      <Path d={d} fill={colors.text} opacity={SHADOW.opacity} transform={`translate(0 ${SHADOW.dy})`} />
      <Path d={d} fill={fill} />
    </>
  );
}

// One loop is 0 → 1. `rest` is where the last loop stops.
function useLoop(ms: number, rest: number, still: boolean, delay: number) {
  const t = useSharedValue(rest);
  useEffect(() => {
    if (still) return;
    t.set(0);
    const full = withTiming(1, { duration: ms, easing: Easing.linear });
    const last = withTiming(rest, { duration: ms * rest, easing: Easing.linear });
    t.set(withDelay(delay, withSequence(withRepeat(full, LOOPS - 1), withTiming(0, { duration: 0 }), last)));
  }, [still, ms, rest, delay, t]);
  return t;
}

// ---------- planting: mound to seed ----------
const P: Box = { x: -4, y: -8, w: 60 };
const P_REST = 0.9; // the seed sits on the ground

export function PlantingSeed({ size, still = false, delay = 0, testID = 'planting-seed' }: Props) {
  const t = useLoop(PLANT_MS, P_REST, still, delay);
  const u = size / P.w;
  const mound = useAnimatedStyle(() => ({
    opacity: interpolate(t.get(), [0, 0.08, 0.5, 0.54], [0, 1, 1, 0], 'clamp'),
    transform: [{ scaleX: interpolate(t.get(), [0.3, 0.36, 0.5], [1, 1.08, 1.25], 'clamp') }, { scaleY: interpolate(t.get(), [0.3, 0.36, 0.5, 0.54], [1, 0.8, 0.1, 0], 'clamp') }],
  }));
  const seed = useAnimatedStyle(() => ({
    opacity: interpolate(t.get(), [0.1, 0.14, 0.92, 1], [0, 1, 1, 0], 'clamp'),
    transform: [
      { translateY: u * interpolate(t.get(), [0.1, 0.21, 0.32, 0.5, 0.58, 0.66], [-38, -30.75, -9, 0, -4, 0], 'clamp') },
      { scaleX: interpolate(t.get(), [0.32, 0.5, 0.58, 0.66], [1, 1.14, 0.96, 1], 'clamp') },
      { scaleY: interpolate(t.get(), [0.32, 0.5, 0.58, 0.66], [1, 0.84, 1.06, 1], 'clamp') },
    ],
  }));
  const layer = { width: size, height: size, viewBox: viewBox(P) };
  return (
    <View testID={testID} style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no">
      <Svg {...layer}>
        <Shadowed d={GROUND} fill={colors.soilGround} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: at(P, size, 25.8, 46.5) }, mound]}>
        <Svg {...layer}>
          <Path d={MOUND} fill={colors.soil} />
          <Path d={MOUND_LIGHT} fill={colors.soilLight} />
          <Circle cx={31.4} cy={40.2} r={1.1} fill={colors.soilLight} />
          <Circle cx={34.6} cy={43.2} r={0.8} fill={colors.soilLight} />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: at(P, size, 25.6, 43.4) }, seed]}>
        <Svg {...layer}>
          <Shadowed d={SEED} fill={plant.seed} />
          <Ellipse cx={23.36} cy={35.84} rx={2.56} ry={1.44} fill={plant.seedLight} />
        </Svg>
      </Animated.View>
    </View>
  );
}

// ---------- watering: the can over a sprout ----------
const W: Box = { x: 0, y: 0, w: 120 };
const POT = 'translate(8 44) scale(1.4)'; // the plant's 52 frame inside the picture
const CAN = 'translate(40 6) scale(0.95)'; // the can's 64 frame
const TILT = -25; // degrees
const DROPS = [42, 47, 52]; // where each drop starts, across
const DROP_TOP = 43;
const DROP_FALL = 33; // down to the leaves
const DROP_SIZE = 0.42;

function WaterDrop({ t, x, order, size }: { t: SharedValue<number>; x: number; order: number; size: number }) {
  const u = size / W.w;
  const style = useAnimatedStyle(() => {
    const pouring = interpolate(t.get(), [0.2, 0.25, 0.64, 0.7], [0, 1, 1, 0], 'clamp');
    const fall = (t.get() * 4 + order / DROPS.length) % 1; // four short falls in one loop
    return { opacity: pouring * interpolate(fall, [0, 0.15, 0.8, 1], [0, 1, 1, 0], 'clamp'), transform: [{ translateY: u * DROP_FALL * fall * fall }] };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={size} height={size} viewBox={viewBox(W)}>
        <Path d={DROP} fill={sky.drop} transform={`translate(${x} ${DROP_TOP}) scale(${DROP_SIZE}) translate(-12 -2)`} />
      </Svg>
    </Animated.View>
  );
}

export function WateringCan({ size, still = false, delay = 0, testID = 'watering-can' }: Props) {
  const t = useLoop(WATER_MS, 1, still, delay);
  const can = useAnimatedStyle(() => ({ transform: [{ rotate: `${interpolate(t.get(), [0, 0.06, 0.18, 0.7, 0.82, 0.88], [0, TILT * 0.2, TILT, TILT, TILT * 0.2, 0], 'clamp')}deg` }] }));
  const sprout = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(t.get(), [0.28, 0.38, 0.5, 0.62, 0.76], [0, -5, 4, -3, 0], 'clamp')}deg` }, { scale: interpolate(t.get(), [0.62, 0.76, 0.9], [1, 1.12, 1], 'clamp') }],
  }));
  const layer = { width: size, height: size, viewBox: viewBox(W) };
  return (
    <View testID={testID} style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no">
      <Svg {...layer}>
        <G transform={POT}>
          <Shadowed d={GROUND} fill={colors.soilGround} />
        </G>
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: at(W, size, 8 + 25.6 * 1.4, 44 + 43.2 * 1.4) }, sprout]}>
        <Svg {...layer}>
          <G transform={POT}>
            <Shadowed d={STEM} fill={plant.stem} />
            <Shadowed d={LEAF_LEFT} fill={plant.stem} />
            <Shadowed d={LEAF_RIGHT} fill={plant.leaf} />
          </G>
        </Svg>
      </Animated.View>
      {still ? null : DROPS.map((x, i) => <WaterDrop key={x} t={t} x={x} order={i} size={size} />)}
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: at(W, size, 40 + 40 * 0.95, 6 + 38 * 0.95) }, can]}>
        <Svg {...layer}>
          <G transform={CAN}>
            <Path d="M51 31c11-1 11 16-2 17" stroke={green.forest} strokeWidth={4} strokeLinecap="round" fill="none" />
            <Path d="M28 37 12.5 21 8.5 25 29 47Z" fill={sky.drop} />
            <Path d="M5.5 28 16 17.5" stroke={green.forest} strokeWidth={5} strokeLinecap="round" />
            <Path d="M26 26h26l-2.5 23a4 4 0 0 1-4 3.5h-13a4 4 0 0 1-4-3.5Z" fill={sky.drop} />
            <Path d="M24.5 26h29" stroke={green.forest} strokeWidth={4} strokeLinecap="round" />
            <Path d="M33 33.5v12" stroke={colors.white} strokeWidth={2.5} strokeLinecap="round" opacity={0.8} />
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
}
