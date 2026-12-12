import { memo, useMemo } from 'react';
import { Platform } from 'react-native';
import Animated, { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';

import SPEC from './grow-spec.json';
import { layerMatrix, layerOpacity, movesIn, seenIn, shown, stepWindow, type GrowLayer, type GrowSpec, type Shape } from './lottie';

// The art of intro card 4 (Hamid's "How a word grows", docs/design/lockwords-grow.json), drawn from grow-spec.json
// on one clock: `frame` runs 0 → 719 (60 fps, 12 s). Each layer is a group whose matrix and opacity follow the
// clock on the UI thread; the shapes inside never change. The lettering is not here: GrowStory draws it as text.
export const GROW = SPEC as unknown as GrowSpec;
export const GROW_LAST = GROW.op - 1; // 719: full bloom, the frame to hold

type Matrix = [number, number, number, number, number, number];
const web = Platform.OS === 'web';
const AnimatedG = Animated.createAnimatedComponent(G);

const Shapes = memo(function Shapes({ shapes }: { shapes: Shape[] }) {
  return shapes.map((s, i) =>
    s.k === 'g' ? (
      <G key={i} transform={s.m as Matrix} opacity={s.o}>
        <Shapes shapes={s.c} />
      </G>
    ) : s.fill ? (
      <Path key={i} d={s.d} fill={s.fill} fillOpacity={s.op} fillRule={s.rule ?? 'nonzero'} />
    ) : (
      <Path key={i} d={s.d} fill="none" stroke={s.stroke} strokeOpacity={s.op} strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" />
    ),
  );
});

// A layer that does not move in this step's frames is drawn still (as it is at the step's start); one that is not on
// screen there is left out. Only what moves runs on every frame.
const Layer = memo(function Layer({ layer, frame, win }: { layer: GrowLayer; frame: SharedValue<number>; win: [number, number] }) {
  if (!seenIn(layer, win[0], win[1])) return null;
  if (!movesIn(layer, win[0], win[1])) return <StillLayer layer={layer} frame={frame} win={win} />;
  return <MovingLayer layer={layer} frame={frame} win={win} />;
});

const StillLayer = memo(function StillLayer({ layer, frame, win }: { layer: GrowLayer; frame: SharedValue<number>; win: [number, number] }) {
  const at = Math.max(0, Math.min(GROW_LAST, Math.max(win[0], layer.ip)));
  return (
    <G transform={layerMatrix(layer.ks, at) as Matrix} opacity={layer.children ? 1 : layerOpacity(layer.ks, at)}>
      {layer.children ? layer.children.map((child, i) => <Layer key={i} layer={child} frame={frame} win={win} />) : <Shapes shapes={layer.shapes ?? []} />}
    </G>
  );
});

const MovingLayer = memo(function MovingLayer({ layer, frame, win }: { layer: GrowLayer; frame: SharedValue<number>; win: [number, number] }) {
  const props = useAnimatedProps<{ opacity: number; transform?: string; matrix?: number[] }>(() => {
    const f = frame.get();
    const matrix = layerMatrix(layer.ks, f);
    // A null layer only carries its children (Lottie does not pass a parent's opacity on).
    const opacity = layer.children ? 1 : shown(layer, f) ? layerOpacity(layer.ks, f) : 0;
    return web ? { transform: `matrix(${matrix.join(' ')})`, opacity } : { matrix, opacity };
  });
  const first = layerMatrix(layer.ks, Math.max(0, win[0])) as Matrix;
  return (
    <AnimatedG transform={first} animatedProps={props}>
      {layer.children ? layer.children.map((child, i) => <Layer key={i} layer={child} frame={frame} win={win} />) : <Shapes shapes={layer.shapes ?? []} />}
    </AnimatedG>
  );
});

export const GrowArt = memo(function GrowArt({ frame, width, step }: { frame: SharedValue<number>; width: number; step: number }) {
  const win = useMemo(() => stepWindow(GROW, step), [step]);
  return (
    <Svg testID="grow-art" width={width} height={(width * GROW.h) / GROW.w} viewBox={`0 0 ${GROW.w} ${GROW.h}`}>
      {GROW.layers.map((layer, i) => (
        <Layer key={i} layer={layer} frame={frame} win={win} />
      ))}
    </Svg>
  );
});
