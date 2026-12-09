import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { useT } from '@/i18n';
import { colors, layout, radius, space, type } from '@/theme/theme';

// Kai's message after a round (round 4) is waiting: one line on top of the Kai tab. "Show message": Kai says it in the
// tab's chat (build 18, item 114; before that it opened a chat page of its own). The line shows when the learner
// opens the Kai tab alone, and for a question that was read but not answered.
export function NoticeLine({ onShow }: { onShow(): void }) {
  const t = useT();
  return (
    <View testID="kai-notice-line" style={styles.line}>
      <Text style={[type.calloutMedium, styles.ink, styles.text]} numberOfLines={2}>
        {t('review.kaiMessage.title')}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('review.kaiMessage.show')} onPress={onShow} hitSlop={space[8]} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={[type.calloutMedium, styles.white]}>{t('review.kaiMessage.show')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space[12], marginHorizontal: layout.sideMargin, marginTop: space[12], padding: space[12], paddingLeft: space[16], borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.greenBg },
  text: { flex: 1 },
  ink: { color: colors.text },
  white: { color: colors.white },
  button: { paddingHorizontal: space[12], height: 36, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.button },
  pressed: { backgroundColor: colors.buttonPressed },
});
