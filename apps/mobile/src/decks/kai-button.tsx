import { Pressable, StyleSheet, View } from 'react-native';

import { useT } from '@/i18n';
import { Kai } from '@/kai/kai';
import { colors, lift, radius } from '@/theme/theme';

const SIZE = 72; // Figma D1 "Kai button (floats, round, opens the chat)"
const KAI_WIDTH = 100;

// The round Kai button that floats over the Decks tab, bottom right. A tap opens the Kai chat full screen.
export function KaiButton({ bottom, onPress }: { bottom: number; onPress(): void }) {
  const t = useT();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('decks.kai.open')} onPress={onPress} style={({ pressed }) => [styles.button, { bottom }, pressed && styles.pressed]}>
      <View pointerEvents="none" style={styles.clip}>
        <Kai size={KAI_WIDTH} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { position: 'absolute', right: 16, width: SIZE, height: SIZE, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.button, ...lift, shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  pressed: { backgroundColor: colors.greenBg },
  clip: { flex: 1, borderRadius: radius.pill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
