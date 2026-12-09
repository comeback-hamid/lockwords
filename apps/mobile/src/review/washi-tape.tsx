import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, ochre } from '@/theme/theme';

// The washi tape strip of Figma V3 (component "Washi tape", 6007:411): a short ochre strip with zigzag ends and light
// stripes, as if it held the card to the page. Drawn only; a screen reader does not see it. Shape exported from Figma.
export const TAPE = { width: 96, height: 28 } as const;
const BODY = 'M3 2L7 6L3 10L7 14L3 18L7 22L3 26H93L89 22L93 18L89 14L93 10L89 6L93 2H3Z';
const STRIPES = 'M14 2V26M30 2V26M46 2V26M62 2V26M78 2V26';

export function WashiTape({ testID, style }: { testID?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View testID={testID} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={style}>
      <Svg width={TAPE.width} height={TAPE.height} viewBox={`0 0 ${TAPE.width} ${TAPE.height}`}>
        <Path d={BODY} fill={ochre.ochre} fillOpacity={0.72} />
        <Path d={STRIPES} stroke={colors.surface} strokeOpacity={0.35} strokeWidth={5} />
      </Svg>
    </View>
  );
}
