import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space, type } from '@/theme/theme';

// A widget that is on the phone: a big green box with a tick, in place of its video and button (openspec
// widget-guide-page; Hamid, 2026-12-05).
export function WidgetDoneBox({ label, testID }: { label: string; testID?: string }) {
  return (
    <View testID={testID} accessible accessibilityLabel={label} style={styles.box}>
      <View style={styles.tick}>
        <Icon name="check" size={24} color={colors.white} />
      </View>
      <Text style={[type.headline, styles.text]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: space[16], padding: space[24], borderRadius: radius.card, backgroundColor: colors.greenBg },
  tick: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.greenText },
  text: { flex: 1, color: colors.greenText },
});
