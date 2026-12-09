import { View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { KaiFigure } from './v3/kai-figure';

export type KaiCanvasProps = { state: string; playKey: number; progress?: number; still: boolean; width: number; tapKey?: number; look?: SharedValue<{ x: number; y: number }>; appear?: boolean };

/** Kai in a browser: the same V3 sprout in a pot as on the phone (react-native-svg and Reanimated both run on the web). */
export function KaiCanvas({ state, playKey, still, width, tapKey, look, appear }: KaiCanvasProps) {
  return (
    <View testID="kai-live">
      <KaiFigure state={state} playKey={playKey} still={still} width={width} tapKey={tapKey} look={look} appear={appear} />
    </View>
  );
}
