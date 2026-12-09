import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type AnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';

import { kaiAfter, kaiLook, type KaiMotion } from './moods';
import { KAI_BASE, KAI_BOX, KAI_MOODS } from './parts';

export type KaiFigureProps = { state: string; playKey: number; still: boolean; width: number };

// The box keeps the old Kai's proportions (28 × 20), so every screen keeps its layout. Kai fits it by height.
const BOX_RATIO = 20 / 28;

// Pivots in the 240 × 260 Figma box.
const RIM: [number, number] = [120, 182]; // the head breathes from the rim
const STEM: [number, number] = [120, 68]; // the leaves sway from the top of the head
const SHOULDER_R: [number, number] = [186, 157]; // the waving arm (Hello mood)
const FEET: [number, number] = [120, 250]; // squash and stretch from the ground

const smooth = Easing.inOut(Easing.sin);

/**
 * The V3 Kai: a sprout in a terracotta pot (Figma r8NCAP58oDg6gIE0vaaFjl, "Kai · character").
 * Drawn from the Figma moods with react-native-svg, moved with Reanimated, so it works the same on the phone and on the web.
 * Idle breathes, blinks and sways its leaves for a few breaths, then rests still (`kaiRest`). Hello waves. Happy hops. Thinking bobs its question mark. Sleepy breathes slowly.
 * `still` (Reduce Motion, or a screen that is not in front) shows the pose with no motion.
 */
export function KaiFigure({ state, playKey, still, width }: KaiFigureProps) {
  // A one-shot state (a wave, a hop…) plays for its hold time, then Kai shows the state it returns to.
  // A new playKey plays it again.
  const play = `${state}:${playKey}`;
  const [ended, setEnded] = useState<string | null>(null);
  useEffect(() => {
    const after = kaiAfter(state);
    if (!after) return;
    const t = setTimeout(() => setEnded(play), after.afterMs);
    return () => clearTimeout(t);
  }, [state, play]);
  const after = kaiAfter(state);
  const shown = after && ended === play ? after.next : state;

  const { mood, motion } = kaiLook(shown);
  const parts = KAI_MOODS[mood];
  const height = Math.round(width * BOX_RATIO);
  const k = height / KAI_BOX.height;
  const figureW = KAI_BOX.width * k;

  const a = useMotion(motion, still, playKey, shown);
  // Pivots in points, worked out here so the style worklets only read numbers.
  const at = (p: [number, number]): [number, number, number] => [p[0] * k, p[1] * k, 0];
  const feet = at(FEET), rim = at(RIM), stem = at(STEM), shoulder = at(SHOULDER_R), eyeLine = at([120, parts.eyeY ?? 138]);

  const body = useAnimatedStyle(() => ({
    transformOrigin: feet,
    transform: [{ translateY: -a.hop.get() * 26 * k }, { scaleY: 1 - a.squash.get() * 0.08 }, { scaleX: 1 + a.squash.get() * 0.05 }],
  }));
  const shadow = useAnimatedStyle(() => ({
    transformOrigin: feet,
    opacity: 1 - a.hop.get() * 0.4,
    transform: [{ scale: 1 - a.hop.get() * 0.3 }],
  }));
  const upper = useAnimatedStyle(() => ({
    transformOrigin: rim,
    transform: [{ scaleY: 1 + a.breath.get() * 0.025 + a.hop.get() * 0.04 }, { scaleX: 1 - a.breath.get() * 0.01 }],
  }));
  const sprout = useAnimatedStyle(() => ({ transformOrigin: stem, transform: [{ rotate: `${(a.sway.get() - 0.5) * 6}deg` }] }));
  const eyes = useAnimatedStyle(() => ({
    transformOrigin: eyeLine,
    transform: [{ scaleY: 1 - a.blink.get() * 0.9 }],
  }));
  const armR = useAnimatedStyle(() => ({ transformOrigin: shoulder, transform: [{ rotate: `${(a.wave.get() - 0.5) * 36}deg` }] }));
  const extra = useAnimatedStyle(() => ({
    opacity: 1 - a.float.get() * 0.35,
    transform: [{ translateY: (a.bob.get() - 0.5) * 6 * k - a.float.get() * 8 * k }],
  }));

  const layer = (xml: string, style?: AnimatedStyle<ViewStyle>) => (xml ? <Part xml={xml} w={figureW} h={height} style={style} /> : null);

  return (
    <View testID="kai-figure" style={{ width, height }}>
      <View testID={`kai-mood-${mood}`} style={[styles.fill, { left: (width - figureW) / 2, width: figureW }]}>
        {layer(KAI_BASE.shadow, shadow)}
        <Group style={body}>
          {layer(KAI_BASE.feet)}
          {layer(KAI_BASE.pot)}
          <Group style={upper}>
            {layer(parts.sprout, sprout)}
            {layer(parts.head)}
            {layer(parts.face)}
            {layer(parts.eyes, eyes)}
            {layer(parts.armL)}
            {layer(parts.armR, motion === 'wave' ? armR : undefined)}
          </Group>
          {layer(KAI_BASE.rim)}
        </Group>
        {layer(parts.extra, extra)}
      </View>
    </View>
  );
}

function Group({ style, children }: { style: AnimatedStyle<ViewStyle>; children: ReactNode }) {
  return (
    <Animated.View pointerEvents="none" style={[styles.fill, style]}>
      {children}
    </Animated.View>
  );
}

function Part({ xml, w, h, style }: { xml: string; w: number; h: number; style?: AnimatedStyle<ViewStyle> }) {
  const doc = useMemo(() => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${KAI_BOX.width} ${KAI_BOX.height}">${xml}</svg>`, [xml]);
  return (
    <Animated.View pointerEvents="none" style={[styles.fill, style]}>
      <SvgXml xml={doc} width={w} height={h} />
    </Animated.View>
  );
}

type Motion = Record<'breath' | 'sway' | 'blink' | 'wave' | 'hop' | 'squash' | 'bob' | 'float', SharedValue<number>>;

const BREATH_MS = { breathe: 1600, sleep: 2800 } as const;
const BREATHS = { breathe: 3, sleep: 2 } as const;
const WAKE_AFTER_MS = 20000;

/**
 * Resting Kai (idle, sleepy) moves for a few breaths, then holds still until something happens (a new state, a tap,
 * a new message: each comes as a new `state` or `playKey`), and wakes by itself after about 20 s. It saves the battery,
 * and test tools see a still screen. The wave, the hop and thinking keep their own moments: they end with their state.
 */
export function kaiRest(motion: KaiMotion): { activeMs: number; wakeAfterMs: number } | null {
  if (motion !== 'breathe' && motion !== 'sleep') return null;
  return { activeMs: BREATH_MS[motion] * 2 * BREATHS[motion], wakeAfterMs: WAKE_AFTER_MS };
}

/** Starts the moves of a motion. Every value rests at its still value, so `still` is the Figma pose. */
function useMotion(motion: KaiMotion, still: boolean, playKey: number, shown: string): Motion {
  const m: Motion = {
    breath: useSharedValue(0),
    sway: useSharedValue(0.5),
    blink: useSharedValue(0),
    wave: useSharedValue(0.5),
    hop: useSharedValue(0),
    squash: useSharedValue(0),
    bob: useSharedValue(0.5),
    float: useSharedValue(0),
  };
  // A resting Kai wakes again by itself: a new number starts its few breaths again.
  const [wake, setWake] = useState(0);
  useEffect(() => {
    const all = Object.values(m);
    all.forEach(cancelAnimation);
    m.breath.set(0);
    m.sway.set(0.5);
    m.blink.set(0);
    m.wave.set(0.5);
    m.hop.set(0);
    m.squash.set(0);
    m.bob.set(0.5);
    m.float.set(0);
    if (still) return;

    const rest = kaiRest(motion);
    const slow = motion === 'sleep';
    const breathMs = slow ? BREATH_MS.sleep : BREATH_MS.breathe;
    // Half breaths: an even number ends where it started (0, the Figma pose). -1 = until the state changes.
    const halves = rest ? 2 * BREATHS[slow ? 'sleep' : 'breathe'] : -1;
    m.breath.set(withRepeat(withTiming(1, { duration: breathMs, easing: smooth }), halves, true));
    const swayMs = slow ? 3600 : 2200;
    const swing = withSequence(
      withTiming(0.8, { duration: swayMs / 2, easing: smooth }),
      withTiming(0.2, { duration: swayMs, easing: smooth }),
      withTiming(0.5, { duration: swayMs / 2, easing: smooth }),
    );
    m.sway.set(withRepeat(swing, rest ? Math.max(1, Math.floor(rest.activeMs / (2 * swayMs))) : -1));
    const blink = () => withSequence(withTiming(1, { duration: 70 }), withTiming(0, { duration: 90 }));
    m.blink.set(rest ? withSequence(withDelay(1200, blink()), withDelay(2200, blink())) : withRepeat(withSequence(withDelay(3200, withTiming(1, { duration: 70 })), withTiming(0, { duration: 90 })), -1));
    const bobMs = motion === 'think' ? 700 : 1100;
    const bob = withSequence(withTiming(1, { duration: bobMs / 2, easing: smooth }), withTiming(0, { duration: bobMs, easing: smooth }), withTiming(0.5, { duration: bobMs / 2, easing: smooth }));
    m.bob.set(withRepeat(bob, rest ? Math.max(1, Math.floor(rest.activeMs / (2 * bobMs))) : -1));

    if (motion === 'wave') {
      m.wave.set(0.1);
      m.wave.set(withRepeat(withTiming(0.9, { duration: 260, easing: smooth }), -1, true));
    }
    if (motion === 'sleep') {
      const zs = Math.max(1, Math.floor((rest?.activeMs ?? 2400) / 2400));
      m.float.set(withSequence(withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), zs), withTiming(0, { duration: 0 })));
    }
    if (motion === 'hop') {
      // Crouch, jump, land with a squash. Two hops.
      const hop = withSequence(
        withDelay(120, withTiming(1, { duration: 230, easing: Easing.out(Easing.quad) })),
        withTiming(0, { duration: 210, easing: Easing.in(Easing.quad) }),
        withDelay(80, withTiming(0, { duration: 160 })),
      );
      const squash = withSequence(
        withTiming(1, { duration: 120 }),
        withTiming(-0.6, { duration: 230 }),
        withTiming(0, { duration: 210 }),
        withTiming(0.8, { duration: 80 }),
        withTiming(0, { duration: 160 }),
      );
      m.hop.set(withRepeat(hop, 2));
      m.squash.set(withRepeat(squash, 2));
    }
    const t = rest ? setTimeout(() => setWake((w) => w + 1), rest.activeMs + rest.wakeAfterMs) : undefined;
    return () => {
      if (t) clearTimeout(t);
      all.forEach(cancelAnimation);
    };
    // The shared values are stable; a new playKey, shown state or wake starts the motion again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motion, still, playKey, shown, wake]);
  return m;
}

const styles = StyleSheet.create({ fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } });
