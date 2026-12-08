import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { useT } from '@/i18n';
import { colors, layout, opacity, radius, space, type } from '@/theme/theme';

// Figma K1 to K4 (V3 Chip Style=Outline): two white pills with a thin line, right above the text box. A tap shows Kai's question at once (no wait).
type Props = { disabled?: boolean; onAddWord(): void; onMakeDeck(): void };

export function AddRow({ disabled = false, onAddWord, onMakeDeck }: Props) {
  const t = useT();
  return (
    <View testID="kai-add-row" style={styles.row}>
      <Pill label={t('kai.tab.addWord')} disabled={disabled} onPress={onAddWord} />
      <Pill label={t('kai.tab.makeDeck')} disabled={disabled} onPress={onMakeDeck} />
    </View>
  );
}

function Pill({ label, disabled, onPress }: { label: string; disabled: boolean; onPress(): void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.pill, pressed && styles.pressed, disabled && styles.disabled]}>
      <Icon name="plus" size={16} color={colors.text} />
      <Text style={[type.callout, styles.ink]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8], paddingHorizontal: layout.sideMargin, paddingBottom: space[12] },
  pill: { flexDirection: 'row', alignItems: 'center', gap: space[4], minHeight: layout.minTapTarget, paddingHorizontal: space[16], borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  pressed: { backgroundColor: colors.chip },
  disabled: { opacity: opacity.disabled },
  ink: { color: colors.text },
});
