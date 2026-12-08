import { View } from 'react-native';

import { KaiFigure } from './v3/kai-figure';

export type KaiCanvasProps = { state: string; playKey: number; progress?: number; still: boolean; width: number };

/** Kai in a browser: the same V3 sprout in a pot as on the phone (react-native-svg and Reanimated both run on the web). */
export function KaiCanvas({ state, playKey, still, width }: KaiCanvasProps) {
  return (
    <View testID="kai-live">
      <KaiFigure state={state} playKey={playKey} still={still} width={width} />
    </View>
  );
}
