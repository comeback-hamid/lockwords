import { Pressable, StyleSheet, View } from 'react-native';

import { useT } from '@/i18n';
import { Kai } from '@/kai/kai';
import { colors, lift, radius } from '@/theme/theme';

const SIZE = 72; // Figma D1 "Kai button (floats, round, opens the chat)"
const KAI_WIDTH = 100;
const DOT = 16;

// The round Kai button that floats over the Decks tab, bottom right. A tap opens the Kai chat full screen.
// `dot`: Kai has something to say (round 2, part 7: the words look too easy or too hard). A red dot sits on the button.
export function KaiButton({ bottom, onPress, dot = false }: { bottom: number; onPress(): void; dot?: boolean }) {
  const t = useT();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={dot ? `${t('decks.kai.open')}, ${t('review.done.kai')}` : t('decks.kai.open')} onPress={onPress} style={({ pressed }) => [styles.button, { bottom }, pressed && styles.pressed]}>
      <View pointerEvents="none" style={styles.clip}>
        <Kai size={KAI_WIDTH} />
      </View>
      {dot ? <View testID="kai-dot" pointerEvents="none" style={styles.dot} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { position: 'absolute', right: 16, width: SIZE, height: SIZE, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.button, ...lift, shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  pressed: { backgroundColor: colors.greenBg },
  dot: { position: 'absolute', top: 0, right: 0, width: DOT, height: DOT, borderRadius: radius.pill, backgroundColor: colors.hard, borderWidth: 2, borderColor: colors.surface },
  clip: { flex: 1, borderRadius: radius.pill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
