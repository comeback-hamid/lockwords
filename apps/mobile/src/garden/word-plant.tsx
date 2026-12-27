import { memo, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Ellipse, G, Path, Rect, type GProps } from 'react-native-svg';

import { useReduceMotion } from '@/components/use-reduce-motion';

import type { GardenEvent } from './event';
import SPEC from './garden-spec.json';
import { GARDEN_STILLS, restMatrix, stillLayers, type GardenClip, type GardenLayer, type GardenShape, type GardenSpec, type GardenStill } from './still';

// A word's plant (b20-garden-animations; guide: docs/design/CHARACTER-KAI-V2.html, "Kai & the word garden 2.2").
// A port of the guide's `WordGarden`: the plant in its terracotta pot on a cream circle, drawn from the guide's vector
// data (src/garden/garden-spec.json, `npm run kai:spec`). With no event it is the still of its stage. With an event
// (plant, water, grow, back; `gardenEvent` in event.ts) that fits the saved stage it plays that clip once on one linear
// clock, then holds the saved stage. An event id plays once per app run, so a recycled row never replays it.
// Reduce Motion: the still at once. No sound and no tap of its own: those stay with the round.
export const GARDEN = SPEC as unknown as GardenSpec;
const web = Platform.OS === 'web';
type Shown = { display?: 'inline' | 'none' };
// Reanimated's types leave `display` out of an animated G; react-native-svg has it (GroupNativeComponent, setDisplay).
export const AnimatedG = Animated.createAnimatedComponent(G as ComponentType<GProps & Shown>);
/**
 * A garden part is only ever on or off, so it is shown or hidden with `display`, never with `opacity`. On Android,
 * react-native-svg 15.16 crashes ("Underflow in restore", GroupView.drawGroup) when a group's opacity goes below 1,
 * back to 1 and below 1 again inside a see-through group (software-mansion/react-native-svg#3136; Google Play,
 * 2026-12-20, on the watering film). A hidden group is not drawn at all, so that path is never taken.
 */
export const shownAs = (on: boolean): 'inline' | 'none' => {
  'worklet';
  return on ? 'inline' : 'none';
};
type Matrix = [number, number, number, number, number, number];

/** The still of a stage number the server sends: below 0 a seed, above 5 a full bloom. */
export const stageId = (stage: number): GardenStill => GARDEN_STILLS[1 + Math.max(0, Math.min(5, Math.round(stage)))];
const fromId = (from: GardenEvent['from']): GardenStill => (from === 'empty' ? 'empty' : stageId(from));

/** The clip an event plays toward a saved stage, if the guide has one (else the still shows). */
export function clipFor(event: GardenEvent | undefined, to: GardenStill): GardenClip | undefined {
  if (!event) return undefined;
  return GARDEN.clips.find((c) => c.action === event.action && c.source === fromId(event.from) && c.target === to);
}

// Event ids already played in this app run (a list row that comes back shows its still).
const played = new Set<string>();

// BEGIN SHARED SAMPLER (the guide's, unchanged: cubic tracks, frame = elapsed ms × frames / durationMs)
function cubic(t: number, a: number, b: number) {
  'worklet';
  const q = 1 - t;
  return 3 * q * q * t * a + 3 * q * t * t * b + t * t * t;
}
function sample(rows: number[][], frame: number, dim: number): number[] {
  'worklet';
  if (rows.length === 1) return rows[0];
  let i = 0;
  while (i + 1 < rows.length && frame >= rows[i + 1][0]) i++;
  const a = rows[i];
  const b = rows[i + 1];
  if (!b || frame <= a[0]) return a.slice(1, dim + 1);
  const x = (frame - a[0]) / (b[0] - a[0]);
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 14; k++) {
    const t = (lo + hi) / 2;
    if (cubic(t, a[dim + 1], a[dim + 3]) < x) lo = t;
    else hi = t;
  }
  const y = cubic((lo + hi) / 2, a[dim + 2], a[dim + 4]);
  const out: number[] = [];
  for (let j = 1; j <= dim; j++) out.push(a[j] + (b[j] - a[j]) * y);
  return out;
}
function transformAt(node: GardenLayer, frame: number) {
  'worklet';
  const p = sample(node.position, frame, 2);
  const s = sample(node.scale, frame, 2);
  const rad = (sample(node.angle, frame, 1)[0] * Math.PI) / 180;
  const c = Math.cos(rad);
  const h = Math.sin(rad);
  const matrix = [s[0] * c, s[0] * h, -s[1] * h, s[1] * c, p[0], p[1]];
  const opacity = (node.start != null && frame < node.start) || (node.end != null && frame >= node.end) || s[0] === 0 || s[1] === 0 ? 0 : 1;
  return { matrix, opacity };
}
// END SHARED SAMPLER

function Artwork({ name }: { name: string }) {
  return (
    <>
      {GARDEN.parts[name].map((shape: GardenShape, i) => {
        const { kind, ...attrs } = shape;
        if (kind === 'path') return <Path key={i} {...(attrs as object)} />;
        if (kind === 'ellipse') return <Ellipse key={i} {...(attrs as object)} />;
        return <Rect key={i} {...(attrs as object)} />;
      })}
    </>
  );
}

const moves = (l: GardenLayer) => l.start != null || l.end != null || l.position.length > 1 || l.scale.length > 1 || l.angle.length > 1;

/** A clock in frames: a shared value, or one derived from another clock (garden-play.tsx). */
export type FrameClock = Pick<SharedValue<number>, 'get'>;

function Moving({ layer, clock, children }: { layer: GardenLayer; clock: FrameClock; children: ReactNode }) {
  const first = transformAt(layer, 0);
  const props = useAnimatedProps<{ display: 'inline' | 'none'; transform?: string; matrix?: number[] }>(() => {
    const { matrix, opacity } = transformAt(layer, clock.get());
    const display = shownAs(opacity === 1);
    return web ? { transform: `matrix(${matrix.join(' ')})`, display } : { matrix, display };
  }, [layer, clock]);
  return (
    <AnimatedG transform={first.matrix as Matrix} display={shownAs(first.opacity === 1)} animatedProps={props}>
      {children}
    </AnimatedG>
  );
}

export function Layers({ layers, clock }: { layers: GardenLayer[]; clock?: FrameClock }) {
  return (
    <>
      {layers.map((l, i) => {
        const children = l.part ? <Artwork name={l.part} /> : <Layers layers={l.children ?? []} clock={clock} />;
        if (clock && moves(l))
          return (
            <Moving key={i} clock={clock} layer={l}>
              {children}
            </Moving>
          );
        const first = clock ? transformAt(l, 0) : { matrix: restMatrix(l), opacity: 1 };
        return (
          <G key={i} transform={first.matrix as Matrix} display={shownAs(first.opacity === 1)}>
            {children}
          </G>
        );
      })}
    </>
  );
}

function PlayOnce({ clip }: { clip: GardenClip }) {
  const clock = useSharedValue(0);
  useEffect(() => {
    clock.set(withTiming(clip.frames, { duration: clip.durationMs, easing: Easing.linear }));
    return () => cancelAnimation(clock);
  }, [clip, clock]);
  return <Layers layers={clip.layers} clock={clock} />;
}

export type WordPlantProps = {
  /** The stage the server saved (0 = seed … 5 = full bloom). */
  stage: number;
  /** Not planted yet: the empty pot. */
  unseen?: boolean;
  /** Too easy: the full bloom. */
  known?: boolean;
  /** A fresh practice event for this word (`gardenEvent`). Leave it out in lists of words at rest. */
  event?: GardenEvent;
  /** Points, square: the word's line height. 20 or more (a one-line row of many may shrink to 16). */
  size?: number;
  /** What a screen reader hears; leave it out when the row around it already says it. */
  label?: string;
  testID?: string;
};

export const WordPlant = memo(function WordPlant({ stage, unseen = false, known = false, event, size = 24, label, testID = 'word-plant' }: WordPlantProps) {
  const reduce = useReduceMotion();
  const to: GardenStill = known ? 'bloom' : unseen ? 'empty' : stageId(stage);
  const key = event ? `${event.id}:${event.action}` : null;
  // Decided once per mount: an event seen before shows the still.
  const [fresh] = useState(() => key !== null && !played.has(key));
  useEffect(() => {
    if (key) played.add(key);
  }, [key]);
  const clip = fresh && !reduce ? clipFor(event, to) : undefined;
  return (
    <View
      testID={testID}
      accessible={label !== undefined}
      accessibilityLabel={label}
      accessibilityRole={label !== undefined ? 'image' : undefined}
      // Square; in a one-line row that shrinks (PlantRow) it gets smaller with its space.
      style={{ width: size, maxWidth: '100%', aspectRatio: 1 }}
      pointerEvents="none"
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${GARDEN.box[0]} ${GARDEN.box[1]}`}>
        {clip && event ? (
          <G testID={`${testID}-clip-${clip.id}`}>
            <PlayOnce key={`${clip.id}-${event.id}`} clip={clip} />
          </G>
        ) : (
          <G testID={`${testID}-still-${to}`}>
            <Layers layers={stillLayers(GARDEN, to)} />
          </G>
        )}
      </Svg>
    </View>
  );
});
