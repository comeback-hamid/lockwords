import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, green, radius, space, type } from '@/theme/theme';

// Figma W2c/W2d: the box is forest green at 14 % over the paper.
const WASH = 0.14;

// A widget that is on the phone: a big green box with a tick, in place of its video and button (openspec
// widget-guide-page; Hamid, 2026-12-05).
export function WidgetDoneBox({ label, testID }: { label: string; testID?: string }) {
  return (
    <View testID={testID} accessible accessibilityLabel={label} style={styles.box}>
      <View testID={testID ? `${testID}-wash` : undefined} style={styles.wash} />
      <View testID={testID ? `${testID}-tick` : undefined} style={styles.tick}>
        <Icon name="check" size={24} color={colors.white} />
      </View>
      <Text style={[type.heading, styles.text]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: space[16], padding: space[16] + 4, borderRadius: radius.sheet, overflow: 'hidden' },
  wash: { ...StyleSheet.absoluteFill, backgroundColor: green.forest, opacity: WASH },
  tick: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: green.forest },
  text: { flex: 1, color: green.forest },
});
