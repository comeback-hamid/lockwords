import { memo, useEffect, useState } from 'react';
import { View } from 'react-native';
import { cancelAnimation, Easing, useAnimatedProps, useDerivedValue, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { G } from 'react-native-svg';

import { useReduceMotion } from '@/components/use-reduce-motion';
import { KAI_STILL_FOR_TESTS } from '@/kai/still-for-tests';

import { stillLayers, type GardenClip, type GardenSpec, type GardenStill } from './still';
import { AnimatedG, GARDEN, Layers, shownAs } from './word-plant';

// Garden clips joined into one small film (Hamid, 2026-12-14; preview: research/lockscreen-words/practice-end-2026-12-14/
// watering-animation-preview.html). The clips come from the guide's garden (garden-spec.json) and are drawn by the
// same sampler as a word's plant (word-plant.tsx); nothing is drawn by hand.
// One linear clock runs over all the clips in clip time; each clip is shown only during its own part, so the pot
// never blinks between two clips. `loop`: after the last clip it holds its last picture for `holdMs`, then starts
// again. Without `loop` it plays once and rests on the last clip's still.
// It rests on that still at once (no clock at all) with Reduce Motion, in Jest, and in a dev build that holds Kai
// still for Maestro (a test tool waits for a screen that never stops moving). A loop also rests after `LOOPS_MAX`
// rounds: a card left open, or behind another tab, does not keep the phone drawing for ever.

/** The watering film of the end of a practice: water the seed once, then it grows up to the flower (not the full bloom). */
export const WATERING = ['water-seed', 'grow-seed-sprout', 'grow-sprout-young', 'grow-young-bud', 'grow-bud-flower'] as const;
export const WATERING_SPEED = 1.5;
export const WATERING_HOLD_MS = 900;
/** The planting film: the empty pot gets its seed. */
export const PLANTING = ['plant'] as const;
export const LOOPS_MAX = 12; // about a minute and a quarter of watering
let live = process.env.NODE_ENV !== 'test';
/** Tests only: let the film run in Jest (it rests there by default, as a looping animation never ends). */
export const setGardenPlayLive = (on: boolean) => void (live = on);
const END_MARGIN_MS = 80; // the still takes over just after the last frame

export type GardenPart = { clip: GardenClip; start: number; last: boolean };
/** `clipMs`: the clips' own length. `playMs`: one showing on the phone's clock. `cycleMs`: one loop with its hold. */
export type GardenFilm = { parts: GardenPart[]; clipMs: number; playMs: number; cycleMs: number; speed: number; rest: GardenStill };

/** The clips in order, each with its start in clip time. A clip id the garden does not have is left out. Pure. */
export function gardenFilm(ids: readonly string[], speed = 1, holdMs = 0, spec: GardenSpec = GARDEN): GardenFilm {
  const clips = ids.flatMap((id) => spec.clips.filter((c) => c.id === id));
  let at = 0;
  const parts = clips.map((clip, i) => {
    const part = { clip, start: at, last: i === clips.length - 1 };
    at += clip.durationMs;
    return part;
  });
  const playMs = at / speed;
  return { parts, clipMs: at, playMs, cycleMs: playMs + holdMs, speed, rest: clips.at(-1)?.target ?? 'seed' };
}

/** Is this part the one on screen at `time` (clip time)? The last part stays on after its end (the hold). */
export function partOn(time: number, start: number, durationMs: number, last: boolean): boolean {
  'worklet';
  return time >= start && (last || time < start + durationMs);
}
/** The part's frame at `time` (clip time), kept inside the clip. */
export function partFrame(time: number, start: number, durationMs: number, frames: number): number {
  'worklet';
  const f = ((time - start) * frames) / durationMs;
  return f < 0 ? 0 : f > frames ? frames : f;
}
/** What is on screen `ms` after the start (the phone's clock): the clip and its frame. Pure, for tests. */
export function filmAt(film: GardenFilm, ms: number, loop = false): { id: string; frame: number } | null {
  const time = (loop ? ms % film.cycleMs : ms) * film.speed;
  const part = film.parts.find((p) => partOn(time, p.start, p.clip.durationMs, p.last));
  return part ? { id: part.clip.id, frame: partFrame(time, part.start, part.clip.durationMs, part.clip.frames) } : null;
}

function Part({ part, time }: { part: GardenPart; time: SharedValue<number> }) {
  const { clip, start, last } = part;
  const frame = useDerivedValue(() => partFrame(time.get(), start, clip.durationMs, clip.frames));
  // Shown or hidden with `display`, never `opacity` (see `shownAs` in word-plant.tsx: an Android crash).
  const props = useAnimatedProps(() => ({ display: shownAs(partOn(time.get(), start, clip.durationMs, last)) }));
  return (
    <AnimatedG display={shownAs(start === 0)} animatedProps={props}>
      <Layers layers={clip.layers} clock={frame} />
    </AnimatedG>
  );
}

function Playing({ film, loop }: { film: GardenFilm; loop: boolean }) {
  const time = useSharedValue(0);
  useEffect(() => {
    // Linear in clip time. In a loop the clock runs on past the last clip for the hold; the last part keeps its last frame.
    const round = withTiming(film.cycleMs * film.speed, { duration: film.cycleMs, easing: Easing.linear });
    const once = withTiming(film.clipMs, { duration: film.playMs, easing: Easing.linear });
    time.set(0);
    time.set(loop ? withRepeat(round, -1, false) : once);
    return () => cancelAnimation(time);
  }, [film, loop, time]);
  return (
    <>
      {film.parts.map((part) => (
        <Part key={part.clip.id} part={part} time={time} />
      ))}
    </>
  );
}

export type GardenPlayProps = {
  /** Clip ids of the garden, in order; each must start where the one before it ended. Pass a constant list. */
  clips: readonly string[];
  speed?: number;
  loop?: boolean;
  /** In a loop: how long the last picture stays before it starts again. */
  holdMs?: number;
  size?: number;
  /** What a screen reader hears; leave it out when the text around it says it. */
  label?: string;
  testID?: string;
};

export const GardenPlay = memo(function GardenPlay({ clips, speed = 1, loop = false, holdMs = 0, size = 96, label, testID = 'garden-play' }: GardenPlayProps) {
  const reduce = useReduceMotion();
  const [film] = useState(() => gardenFilm(clips, speed, holdMs));
  const [over, setOver] = useState(false);
  const still = reduce || !live || KAI_STILL_FOR_TESTS || over || !film.parts.length;
  useEffect(() => {
    if (still) return;
    const end = setTimeout(() => setOver(true), loop ? film.cycleMs * LOOPS_MAX - holdMs / 2 : film.playMs + END_MARGIN_MS);
    return () => clearTimeout(end);
  }, [still, loop, film, holdMs]);
  return (
    <View testID={testID} accessible={label !== undefined} accessibilityLabel={label} accessibilityRole={label !== undefined ? 'image' : undefined} style={{ width: size, height: size }} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox={`0 0 ${GARDEN.box[0]} ${GARDEN.box[1]}`}>
        {still ? (
          <G testID={`${testID}-still-${film.rest}`}>
            <Layers layers={stillLayers(GARDEN, film.rest)} />
          </G>
        ) : (
          <G testID={`${testID}-playing`}>
            <Playing film={film} loop={loop} />
          </G>
        )}
      </Svg>
    </View>
  );
});
