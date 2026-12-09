import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';

import { useT } from '@/i18n';
import { KaiCanvas } from './kai-canvas';
import { KAI_STILL_FOR_TESTS } from './still-for-tests';
import type { KaiState } from './states';

export type { KaiState } from './states';

type Props = {
  /** Any Kai state. One-shot states (greeting, celebrate, oops…) return by themselves. Left out = idle. */
  state?: KaiState;
  /** Kai is speaking right now (its line is being typed or played): mouth moves, body bounces, sound flies out. */
  talking?: boolean;
  /** The learner is typing or speaking right now: Kai leans in with its ears up. */
  listening?: boolean;
  /** Change it to play the same state again (O2: tap Kai, it waves again). */
  playKey?: number;
  /** 0 to 1 while `making`. Kept for the screens that pass it; the V3 Kai shows thinking while it makes. */
  progress?: number;
  /** Width in points. The height is 20/28 of it, as the old Kai, so no layout moves. */
  size?: number;
  onPress?: () => void;
};

// Figma's "Kai / …" instances are the 240 × 260 figure. Kai's box is as tall as the figure and wider (28 × 20), so a
// Figma height H needs size H · 28/20; the figure is H · 240/260 wide, centered, with `kaiSidePad` on each side.
export const kaiSizeFor = (figmaHeight: number) => Math.round((figmaHeight * 28) / 20);
export const kaiSidePad = (figmaHeight: number) => (kaiSizeFor(figmaHeight) - (figmaHeight * 240) / 260) / 2;

// Live Kai: the V3 sprout in a pot (src/kai/v3). Use this everywhere Kai shows in the app.
export function Kai({ state = 'idle', talking = false, listening = false, playKey = 0, progress, size = 150, onPress }: Props) {
  const t = useT();
  const still = useReduceMotion() || KAI_STILL_FOR_TESTS;
  const canvas = <KaiCanvas state={liveState(state, talking, listening)} playKey={playKey} progress={progress} still={still} width={size} />;
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.kai')} onPress={onPress}>
        {canvas}
      </Pressable>
    );
  }
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('common.kai')}>
      {canvas}
    </View>
  );
}

// Talking and listening show over a resting state only. A state that says something itself
// (thinking, making, celebrate, oops, a wave…) is never cut off. Talking wins over listening.
const RESTING: readonly KaiState[] = ['idle', 'waiting', 'sleeping'];
export function liveState(state: KaiState, talking: boolean, listening: boolean): KaiState {
  if (!RESTING.includes(state)) return state;
  return talking ? 'speaking' : listening ? 'listening' : state;
}

function useReduceMotion() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => live && setOn(v), () => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setOn);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return on;
}
