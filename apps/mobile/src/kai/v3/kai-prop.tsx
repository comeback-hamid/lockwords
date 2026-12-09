import { useEffect, useMemo } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';

import type { KaiDrawn } from './engine';
import SPEC from './kai-spec.json';

// The thing next to Kai: stars, a question mark, sound arcs, a speech bubble, a word card, a sweat drop, a heart, two z.
// Guide: "props". One at a time; it pops in after a short wait and fades out fast. Its loop reads the engine's clock,
// so it stands still when Kai rests.

type Item = [number, number, number, string];
type PropSpec = { pivot: number[]; loop: string; periodMs: number; staggerMs?: number; amp?: number; tip?: number; svg?: string; star?: string; items?: (Item | string)[]; shadow?: boolean };
const PROPS = SPEC.props as unknown as Record<string, PropSpec>;
const R = SPEC.rules;
const [BOX_W, BOX_H] = SPEC.box;
const TAU = Math.PI * 2;
const INK = '#2A2A22';

const q = (svg: string) => svg.replace(/'/g, '"');
const doc = (inner: string, viewBox = `0 0 ${BOX_W} ${BOX_H}`) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${q(inner)}</svg>`;
// A paper prop (the bubble, the card) has a soft shadow: the same shape, a little lower, in faint ink.
const withShadow = (svg: string) => `<g opacity="0.12" transform="translate(0 1.6)">${svg.replace(/fill='#[0-9A-Fa-f]{6}'/g, `fill='${INK}'`)}</g>${svg}`;

export type KaiPropProps = { name: string; shown: boolean; pose: SharedValue<KaiDrawn>; k: number; still: boolean; speaking: boolean; listening: boolean };

export function KaiProp({ name, shown, pose, k, still, speaking, listening }: KaiPropProps) {
  const p = PROPS[name];
  const vis = useSharedValue(still && shown ? 1 : 0);
  useEffect(() => {
    if (still) vis.set(shown ? 1 : 0);
    else if (shown) vis.set(withDelay(R.propWaitMs, withTiming(1, { duration: R.propInMs, easing: Easing.linear })));
    else vis.set(withTiming(0, { duration: R.propOutMs, easing: Easing.linear }));
  }, [shown, still, vis]);
  const pivot: [number, number, number] = [p.pivot[0] * k, p.pivot[1] * k, 0];
  const pop = useAnimatedStyle(() => {
    const v = vis.get();
    if (!shown) return { transformOrigin: pivot, opacity: v, transform: [{ scale: 0.6 + 0.4 * v }] };
    const back = 1 + 2.7 * Math.pow(v - 1, 3) + 1.7 * Math.pow(v - 1, 2);
    return { transformOrigin: pivot, opacity: Math.min(1, v * 2.5), transform: [{ scale: 0.4 + 0.6 * back }] };
  });
  const common = { p, pose, k, speaking, listening };
  const items = p.items ?? [];
  return (
    <Animated.View testID={`kai-prop-${name}`} pointerEvents="none" style={[styles.fill, pop]}>
      {name === 'bubble' ? (
        <Piece {...common} i={-1} xml={doc(withShadow(p.svg!))}>
          {items.map((it, i) => (
            <Piece key={i} {...common} i={i} dot={it as Item} />
          ))}
        </Piece>
      ) : (
        <>
          {p.svg ? <Piece {...common} i={-1} xml={doc(p.shadow ? withShadow(p.svg) : p.svg)} /> : null}
          {items.map((it, i) =>
            typeof it === 'string' ? <Piece key={i} {...common} i={i} xml={doc(it)} /> : <Piece key={i} {...common} i={i} star={it} />,
          )}
        </>
      )}
    </Animated.View>
  );
}

type PieceProps = {
  p: PropSpec;
  pose: SharedValue<KaiDrawn>;
  k: number;
  speaking: boolean;
  listening: boolean;
  /** -1 = the prop's body; 0.. = one of its items. */
  i: number;
  xml?: string;
  star?: Item;
  dot?: Item;
  children?: React.ReactNode;
};

/** One moving piece of a prop. The eight loops of the guide ("propLoop"); t < 0 is the still picture. */
function Piece({ p, pose, k, speaking, listening, i, xml, star, dot, children }: PieceProps) {
  const { loop, periodMs, staggerMs = 0, amp = 0, tip = 0 } = p;
  const pivot: [number, number, number] = [p.pivot[0] * k, p.pivot[1] * k, 0];
  const style = useAnimatedStyle((): ViewStyle => {
    const d = pose.get();
    const t = d.t;
    const off = t < 0;
    const cyc = (ms: number) => (((ms % periodMs) + periodMs) % periodMs) / periodMs;
    if (loop === 'twinkle') {
      const ph = off ? 0.5 : cyc(t - i * staggerMs);
      const tw = 0.5 - 0.5 * Math.cos(TAU * ph);
      return { opacity: 0.35 + 0.65 * tw, transform: [{ rotate: `${off ? 0 : 90 * ph}deg` }, { scale: 0.45 + 0.55 * tw }] };
    }
    if (loop === 'bob' || loop === 'float') {
      const ph = off ? 0 : (TAU * t) / periodMs;
      return { transformOrigin: pivot, transform: [{ translateY: -amp * Math.sin(ph) * k }, { rotate: `${tip * Math.sin(ph + 0.9)}deg` }] };
    }
    if (loop === 'pulse') {
      const lv = !off && listening ? 0.25 + 0.75 * d.lvl : 1;
      const ph = off ? 0 : cyc(t - i * 260);
      const bump = off ? 1 : Math.max(0, 1 - Math.abs(ph - 0.2) / 0.3);
      return { opacity: lv * (0.35 + 0.65 * bump) * (i ? 0.7 : 1) };
    }
    if (loop === 'dots') {
      if (i < 0) return { transform: [{ translateY: off ? 0 : -1.5 * Math.sin((TAU * t) / 2400) * k }] };
      const talking = !speaking || d.lvl > 0.08;
      const ph = off || !talking ? 1 : cyc(t - i * staggerMs);
      const hop = ph < 0.35 ? Math.sin((Math.PI * ph) / 0.35) : 0;
      return { transform: [{ translateY: -amp * hop * k }] };
    }
    if (loop === 'slide') {
      if (off) return { opacity: 1 };
      const ph = cyc(t);
      const x = Math.min(1, ph / 0.75);
      return { opacity: ph < 0.1 ? ph / 0.1 : ph > 0.55 ? Math.max(0, 1 - (ph - 0.55) / 0.2) : 1, transform: [{ translateY: amp * x * x * x * k }] };
    }
    if (loop === 'beat') {
      const ph = off ? 0.6 : cyc(t);
      const bump = (a: number, b: number) => (ph > a && ph < b ? Math.sin((Math.PI * (ph - a)) / (b - a)) : 0);
      return { transformOrigin: pivot, transform: [{ translateY: off ? 0 : -1.5 * Math.sin((TAU * t) / 2800) * k }, { scale: 1 + amp * bump(0, 0.2) + amp * 0.6 * bump(0.22, 0.42) }] };
    }
    if (loop === 'rise') {
      if (off) return { opacity: 1 };
      const at = t - i * staggerMs;
      if (at < 0) return { opacity: 0 };
      const ph = cyc(at);
      return { opacity: ph < 0.2 ? ph / 0.2 : ph > 0.7 ? (1 - ph) / 0.3 : 1, transform: [{ translateX: 3 * ph * k }, { translateY: -amp * ph * k }] };
    }
    return {};
  });

  const small = useMemo(() => {
    if (star) {
      const [x, y, size, color] = star;
      const half = size + 1;
      return { box: [x - half, y - half, half * 2], xml: doc(`<path transform="scale(${size / 10})" d="${PROPS.sparkles.star}" fill="${color}"/>`, `${-half} ${-half} ${half * 2} ${half * 2}`) };
    }
    if (dot) {
      const [x, y, r, color] = dot;
      return { box: [x - r, y - r, r * 2], xml: doc(`<circle r="${r}" fill="${color}"/>`, `${-r} ${-r} ${r * 2} ${r * 2}`) };
    }
    return null;
  }, [star, dot]);

  if (small) {
    const [x, y, side] = small.box;
    return (
      <Animated.View pointerEvents="none" style={[styles.at, { left: x * k, top: y * k, width: side * k, height: side * k }, style]}>
        <SvgXml xml={small.xml} width={side * k} height={side * k} />
      </Animated.View>
    );
  }
  return (
    <Animated.View pointerEvents="none" style={[styles.fill, style]}>
      {xml ? <SvgXml xml={xml} width={BOX_W * k} height={BOX_H * k} /> : null}
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  at: { position: 'absolute' },
});
