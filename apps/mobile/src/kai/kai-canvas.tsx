import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import { KaiFigure } from './v3/kai-figure';

export type KaiCanvasProps = { state: string; playKey: number; progress?: number; still: boolean; width: number; tapKey?: number; look?: SharedValue<{ x: number; y: number }>; appear?: boolean };

// A screen left behind in the stack keeps its views. Kai stops moving a moment after its screen leaves the front
// (the slide away still shows it), so a hidden Kai never keeps the phone, or Maestro, waiting for the screen to settle.
const HIDE_AFTER_MS = 400;

/** Kai on the phone: the V3 sprout in a pot (src/kai/v3). */
export function KaiCanvas({ state, playKey, still, width, tapKey, look, appear }: KaiCanvasProps) {
  const focused = useIsFocused();
  const [live, setLive] = useState(focused);
  useEffect(() => {
    const t = setTimeout(() => setLive(focused), focused ? 0 : HIDE_AFTER_MS);
    return () => clearTimeout(t);
  }, [focused]);
  return <KaiFigure state={state} playKey={playKey} still={still || !(live || focused)} width={width} tapKey={tapKey} look={look} appear={appear} />;
}
