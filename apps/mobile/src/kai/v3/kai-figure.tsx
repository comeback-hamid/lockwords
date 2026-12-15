import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming, type AnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';

import { kaiBasePose, kaiSet, kaiStep, kaiStill, newKaiMem, type KaiDrawn, type KaiMem } from './engine';
import { useFrames } from './frames';
import { KaiProp } from './kai-prop';
import SPEC from './kai-spec.json';
import { kaiAfter, kaiLook, kaiPlays, kaiRests, kaiReturnsToPrevious, type KaiMotion } from './moods';

import { LTR } from '@/platform/left-to-right';

export type KaiFigureProps = {
  state: string;
  playKey: number;
  still: boolean;
  width: number;
  /** Change it to play the tap reaction (a squash and a spring) over what Kai is doing. */
  tapKey?: number;
  /** Where Kai looks while his state is `curious`: x and y from -1 to 1. */
  look?: SharedValue<{ x: number; y: number }>;
  /** Kai pops in first (guide: "enter"), then plays his state. For a Kai that arrives with his screen. */
  appear?: boolean;
};

// The box keeps the old Kai's proportions (28 × 20), so every screen keeps its layout. Kai fits it by height.
const BOX_RATIO = 20 / 28;
const [BOX_W, BOX_H] = SPEC.box;
const PIN = SPEC.pivots;
const PARTS = SPEC.parts;
const TAP_MS = (SPEC.states.tap as { holdMs: number }).holdMs;
const ENTER_MS = (SPEC.states.enter as { holdMs: number }).holdMs;
const NO_PROPS_UNDER = 64; // guide, "sizes": a prop is too small to read under 64 pt
const REST_FADE_MS = 1500; // the small moves fade out, then the frame loop stops
const RM_FADE_MS = SPEC.rules.reduceMotionFadeMs; // guide 2.2, rules.reduceMotion.fadeMs (200)

/**
 * Guide 2.2, Reduce Motion: nothing travels, a change of state is a 200 ms fade. The old picture dims to 30% by half
 * way, the new one shows from half way and comes back to full. `ms` = time since the change. Pure, for tests.
 */
export function reduceFade(ms: number): { opacity: number; showNew: boolean } {
  const f = ms / RM_FADE_MS;
  if (f >= 1) return { opacity: 1, showNew: true };
  return f < 0.5 ? { opacity: 1 - f * 1.4, showNew: false } : { opacity: 0.3 + (f - 0.5) * 1.4, showNew: true };
}

/**
 * Guide 2.2, "propSwap": the prop that leaves shrinks and fades from where it is. Both props live in one keyed list,
 * so the old one keeps its own view (and its size and opacity) when the new one comes. Pure, for tests.
 */
export function propLayers(before: string | null, now: string | null): { name: string; shown: boolean }[] {
  return [...(before && before !== now ? [{ name: before, shown: false }] : []), ...(now ? [{ name: now, shown: true }] : [])];
}

const q = (svg: string) => svg.replace(/'/g, '"');
const doc = (inner: string, viewBox = `0 0 ${BOX_W} ${BOX_H}`) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${q(inner)}</svg>`;
const FULL = Object.fromEntries(Object.entries(PARTS).map(([id, svg]) => [id, doc(svg)])) as Record<keyof typeof PARTS, string>;
// Face shapes are drawn around their own pin, each in a small view of its own.
const EYE = { w: 28, h: 32 };
const MOUTH = { w: 36, h: 32, pinY: 10 };
const BROWS = { x: 78, y: 104, w: 84, h: 24 };
const EYES = Object.entries(SPEC.eyes).map(([name, svg]) => ({ name, xml: doc(svg, `${-EYE.w / 2} ${-EYE.h / 2} ${EYE.w} ${EYE.h}`) }));
const MOUTHS = Object.entries(SPEC.mouths).map(([name, svg]) => ({ name, xml: doc(svg, `${-MOUTH.w / 2} ${-MOUTH.pinY} ${MOUTH.w} ${MOUTH.h}`) }));
const BROW_SHAPES = Object.entries(SPEC.brows).filter(([, svg]) => svg).map(([name, svg]) => ({ name, xml: doc(svg, `${BROWS.x} ${BROWS.y} ${BROWS.w} ${BROWS.h}`) }));

/**
 * The V3 Kai: a sprout in a terracotta pot (Figma r8NCAP58oDg6gIE0vaaFjl, "Kai · character"), as one puppet.
 * How he moves is the animation guide, docs/design/CHARACTER-KAI-V2.html: the engine (engine.ts) works out a pose every
 * frame on the UI thread, and this file turns the pose into view transforms (the guide's table "transforms").
 * Drawn with react-native-svg and moved with Reanimated, so it is the same on the phone and on the web.
 * `still` (Reduce Motion, or a screen that is not in front) shows the state's pose with no motion.
 */
export function KaiFigure({ state, playKey, still, width, tapKey = 0, look, appear = false }: KaiFigureProps) {
  // A Kai that arrives with his screen pops in first, then plays his state from its beginning.
  const [entered, setEntered] = useState(!appear);
  useEffect(() => {
    if (entered) return;
    const t = setTimeout(() => setEntered(true), still ? 0 : ENTER_MS);
    return () => clearTimeout(t);
  }, [entered, still]);
  const entering = !entered && !still;

  // A one-shot state (a wave, a hop…) plays for its hold time, then Kai shows the state it returns to.
  // A new playKey plays it again. It starts after the pop-in.
  // Reduce Motion (guide 2.2): a one-shot shows once and returns; a new playKey does not play it again.
  const play = still ? state : `${state}:${playKey}`;
  const [ended, setEnded] = useState<string | null>(null);
  useEffect(() => {
    const after = kaiAfter(state);
    if (!after || entering) return;
    const t = setTimeout(() => setEnded(play), after.afterMs);
    return () => clearTimeout(t);
  }, [state, play, entering]);
  // The mood Kai was in before a reaction: a tap, a yes or a cheer goes back to it.
  const [mood, setMood] = useState(kaiAfter(state) ? 'idle' : state);
  if (!kaiAfter(state) && mood !== state) setMood(state);
  const after = kaiAfter(state);
  const shown = after && ended === play ? (kaiReturnsToPrevious(state) ? mood : after.next) : state;

  // A tap plays over whatever Kai shows.
  const [tapDone, setTapDone] = useState(tapKey);
  useEffect(() => {
    if (tapKey === tapDone) return;
    const t = setTimeout(() => setTapDone(tapKey), TAP_MS);
    return () => clearTimeout(t);
  }, [tapKey, tapDone]);
  const tapping = tapKey !== tapDone && !still;

  const guide = entering ? 'enter' : tapping ? 'tap' : kaiPlays(shown);
  const under = tapping ? kaiPlays(shown) : kaiPlays(mood);
  const height = Math.round(width * BOX_RATIO);
  const k = height / BOX_H;
  const figureW = BOX_W * k;

  const { pose, fade } = useKaiEngine({ guide, under, still, look, startKey: `${play}:${shown}:${tapKey}:${entering}`, rest: entering || tapping ? null : kaiRests(shown) });

  // The prop is the state's own (a timeline never changes it). The one before it fades out.
  const prop = height >= NO_PROPS_UNDER ? kaiBasePose(guide, under).prop : null;
  const [props, setProps] = useState<{ now: string | null; before: string | null }>({ now: prop, before: null });
  if (props.now !== prop) setProps({ now: prop, before: props.now });

  // Pins in points, worked out here so the style worklets only read numbers.
  const at = (p: number[]): [number, number, number] => [p[0] * k, p[1] * k, 0];
  const ground = at(PIN.ground), shadowAt = at(PIN.shadow), leanAt = at(PIN.lean), stretchAt = at(PIN.stretch);
  const stemAt = at(PIN.stemBase), leavesAt = at(PIN.leaves), shoulderL = at(PIN.shoulderL), shoulderR = at(PIN.shoulderR);

  const whole = useAnimatedStyle(() => {
    const d = pose.get();
    return { transformOrigin: ground, opacity: Math.max(0, Math.min(1, d.alpha)) * fade.get(), transform: [{ scale: d.scale }] };
  });
  const shadow = useAnimatedStyle(() => {
    const h = Math.max(0, Math.min(1, pose.get().lift / 26));
    return { transformOrigin: shadowAt, opacity: 1 - 0.4 * h, transform: [{ scale: 1 - 0.3 * h }] };
  });
  const body = useAnimatedStyle(() => {
    const d = pose.get();
    return { transformOrigin: ground, transform: [{ translateY: -d.lift * k }, { rotate: `${d.tilt}deg` }, { scaleX: d.sx }, { scaleY: d.sy }] };
  });
  const lean = useAnimatedStyle(() => ({ transformOrigin: leanAt, transform: [{ rotate: `${pose.get().lean}deg` }] }));
  const stretch = useAnimatedStyle(() => {
    const s = pose.get().stretch;
    return { transformOrigin: stretchAt, transform: [{ scaleX: 1 - 0.75 * s }, { scaleY: 1 + s }] };
  });
  const sprout = useAnimatedStyle(() => ({ transformOrigin: stemAt, transform: [{ rotate: `${pose.get().stem}deg` }] }));
  const leafL = useAnimatedStyle(() => ({ transformOrigin: leavesAt, transform: [{ rotate: `${pose.get().leafL}deg` }] }));
  const leafR = useAnimatedStyle(() => ({ transformOrigin: leavesAt, transform: [{ rotate: `${-pose.get().leafR}deg` }] }));
  const armL = useAnimatedStyle(() => ({ transformOrigin: shoulderL, transform: [{ rotate: `${pose.get().armL}deg` }] }));
  const armR = useAnimatedStyle(() => ({ transformOrigin: shoulderR, transform: [{ rotate: `${-pose.get().armR}deg` }] }));
  const face = useAnimatedStyle(() => {
    const d = pose.get();
    return { transform: [{ translateX: d.faceDx * k }, { translateY: d.faceDy * k }] };
  });
  const cheeks = useAnimatedStyle(() => ({ opacity: pose.get().cheek }));
  const eye = useAnimatedStyle(() => {
    const d = pose.get();
    const s = Math.max(0.02, d.eyeS);
    return { transform: [{ translateX: d.eyeDx * k }, { translateY: d.eyeDy * k }, { scaleX: s }, { scaleY: s * d.blink }] };
  });
  const mouthPin: [number, number, number] = [(MOUTH.w / 2) * k, MOUTH.pinY * k, 0];
  const mouth = useAnimatedStyle(() => {
    const d = pose.get();
    return { transformOrigin: mouthPin, transform: [{ scaleX: d.mouthW }, { scaleY: d.mouthH }] };
  });

  const part = (id: keyof typeof PARTS, style?: AnimatedStyle<ViewStyle>) => (
    <Animated.View pointerEvents="none" style={[styles.fill, style]}>
      <SvgXml xml={FULL[id]} width={figureW} height={height} />
    </Animated.View>
  );
  const eyeAt = (pin: number[]) => ({ left: (pin[0] - EYE.w / 2) * k, top: (pin[1] - EYE.h / 2) * k, width: EYE.w * k, height: EYE.h * k });
  const eyeView = (pin: number[]) => (
    <Animated.View pointerEvents="none" style={[styles.at, eyeAt(pin), eye]}>
      {EYES.map((s) => (
        <Shape key={s.name} pose={pose} field="eyes" name={s.name} xml={s.xml} w={EYE.w * k} h={EYE.h * k} />
      ))}
    </Animated.View>
  );
  const propProps = { pose, k, still, speaking: guide === 'speaking', listening: guide === 'listening' };

  return (
    <View testID="kai-figure" style={{ width, height, ...LTR }}>
      <View testID={`kai-mood-${kaiLook(shown).mood}`} style={[styles.fill, { left: (width - figureW) / 2, width: figureW }]}>
        <Group style={whole}>
          {part('shadow', shadow)}
          <Group style={body}>
            {part('feet')}
            {part('pot')}
            <Group style={lean}>
              <Group style={stretch}>
                <Group style={sprout}>
                  {part('stem')}
                  {part('leafL', leafL)}
                  {part('leafR', leafR)}
                </Group>
                {part('head')}
                <Group style={face}>
                  {part('cheeks', cheeks)}
                  <View pointerEvents="none" style={[styles.at, { left: BROWS.x * k, top: BROWS.y * k, width: BROWS.w * k, height: BROWS.h * k }]}>
                    {BROW_SHAPES.map((s) => (
                      <Shape key={s.name} pose={pose} field="brows" name={s.name} xml={s.xml} w={BROWS.w * k} h={BROWS.h * k} />
                    ))}
                  </View>
                  {eyeView(PIN.eyeL)}
                  {eyeView(PIN.eyeR)}
                  <Animated.View
                    pointerEvents="none"
                    style={[styles.at, { left: (PIN.mouth[0] - MOUTH.w / 2) * k, top: (PIN.mouth[1] - MOUTH.pinY) * k, width: MOUTH.w * k, height: MOUTH.h * k }, mouth]}
                  >
                    {MOUTHS.map((s) => (
                      <Shape key={s.name} pose={pose} field="mouth" name={s.name} xml={s.xml} w={MOUTH.w * k} h={MOUTH.h * k} />
                    ))}
                  </Animated.View>
                </Group>
                {part('armL', armL)}
                {part('armR', armR)}
              </Group>
            </Group>
            {part('rim')}
          </Group>
          {propLayers(props.before, props.now).map((p) => (
            <KaiProp key={p.name} name={p.name} shown={p.shown} {...propProps} />
          ))}
        </Group>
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

/** One face shape. All shapes of a part are drawn; only the pose's one shows (shapes swap, they never bend). */
function Shape({ pose, field, name, xml, w, h }: { pose: SharedValue<KaiDrawn>; field: 'eyes' | 'brows' | 'mouth'; name: string; xml: string; w: number; h: number }) {
  const style = useAnimatedStyle(() => ({ opacity: pose.get()[field] === name ? 1 : 0 }));
  return (
    <Animated.View pointerEvents="none" style={[styles.fill, style]}>
      <SvgXml xml={xml} width={w} height={h} />
    </Animated.View>
  );
}

type EngineArgs = {
  guide: string;
  under: string;
  still: boolean;
  look?: SharedValue<{ x: number; y: number }>;
  /** A new value starts the state again from its beginning. */
  startKey: string;
  rest: { activeMs: number; wakeAfterMs: number } | null;
};

/** Runs the engine on the UI thread, one step per frame, and gives the pose to draw (and the Reduce Motion fade). */
function useKaiEngine({ guide, under, still, look, startKey, rest }: EngineArgs): { pose: SharedValue<KaiDrawn>; fade: SharedValue<number> } {
  const pose = useSharedValue<KaiDrawn>(kaiStill(still ? guide : 'idle', under));
  const fade = useSharedValue(1);
  const shownStill = useSharedValue<string | null>(still ? `${guide}:${under}` : null);
  const mem = useSharedValue<KaiMem | null>(null);
  const cmd = useSharedValue({ guide, under, n: 0 });
  const seen = useSharedValue(-1);
  const resting = useSharedValue(false);
  const frame = useFrames((dt) => {
    'worklet';
    const c = cmd.get();
    let m = mem.get();
    if (!m) m = newKaiMem('idle', 'idle'); // Kai starts in his idle pose and moves into his state
    if (seen.get() !== c.n) {
      seen.set(c.n);
      kaiSet(m, c.guide, c.under);
    }
    const l = look ? look.get() : null;
    pose.set(kaiStep(m, dt, { level: -1, lookX: l ? l.x : 0, lookY: l ? l.y : 0, rest: resting.get() }, Math.random));
    mem.set(m);
  });
  // A resting Kai wakes again by itself: a new number starts its few breaths again.
  const [wake, setWake] = useState(0);
  const activeMs = rest?.activeMs, wakeAfterMs = rest?.wakeAfterMs;
  useEffect(() => {
    if (still) {
      frame.setActive(false);
      mem.set(null);
      seen.set(-1);
      // Reduce Motion (guide 2.2): a new state fades in over 200 ms; the picture changes at half way.
      const key = `${guide}:${under}`;
      const before = shownStill.get();
      shownStill.set(key);
      if (before === null || before === key) {
        pose.set(kaiStill(guide, under));
        return;
      }
      const half = RM_FADE_MS / 2;
      fade.set(withSequence(withTiming(reduceFade(half - 1).opacity, { duration: half, easing: Easing.linear }), withTiming(1, { duration: half, easing: Easing.linear })));
      const t = setTimeout(() => pose.set(kaiStill(guide, under)), half);
      return () => clearTimeout(t);
    }
    shownStill.set(null);
    fade.set(1);
    cmd.set({ guide, under, n: cmd.get().n + 1 });
    resting.set(false);
    frame.setActive(true);
    if (activeMs == null || wakeAfterMs == null) return () => frame.setActive(false);
    const timers = [
      setTimeout(() => resting.set(true), activeMs),
      setTimeout(() => frame.setActive(false), activeMs + REST_FADE_MS),
      setTimeout(() => setWake((w) => w + 1), activeMs + wakeAfterMs),
    ];
    return () => {
      timers.forEach(clearTimeout);
      frame.setActive(false);
    };
    // The shared values and the frame callback are stable; a new startKey or wake starts the state again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guide, under, still, startKey, wake, activeMs, wakeAfterMs]);
  return { pose, fade };
}

/**
 * Resting Kai (idle, sleepy) moves for a few breaths, then holds still until something happens (a new state, a tap,
 * a new message: each comes as a new `state` or `playKey`), and wakes by itself after about 20 s. It saves the battery,
 * and test tools see a still screen. The wave, the hop and thinking keep their own moments: they end with their state.
 */
export function kaiRest(motion: KaiMotion): { activeMs: number; wakeAfterMs: number } | null {
  if (motion !== 'breathe' && motion !== 'sleep') return null;
  return kaiRests(motion === 'sleep' ? 'sleeping' : 'idle');
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  at: { position: 'absolute' },
});
