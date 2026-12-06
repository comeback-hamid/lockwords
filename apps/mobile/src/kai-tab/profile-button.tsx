import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/components/icon';
import { useT } from '@/i18n';
import { colors, layout, radius } from '@/theme/theme';

// The round Profile button at the top right of the Kai tab (round 5, Figma KT1): Profile is not a tab any more.
export function ProfileButton({ onPress }: { onPress(): void }) {
  const t = useT();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('tabs.profile')} onPress={onPress} hitSlop={2} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Icon name="people" size={24} color={colors.muted} />
    </Pressable>
  );
}

const SIZE = 40; // Figma "Profile button (round, opens Profile)"; with hitSlop it is a full tap target
const styles = StyleSheet.create({
  button: { width: SIZE, height: SIZE, minWidth: SIZE, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginTop: (layout.minTapTarget - SIZE) / 2 },
  pressed: { backgroundColor: colors.chip },
});
