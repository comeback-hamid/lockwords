import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { LangText } from '@/components/lang-text';
import { PlantStage } from '@/components/plant-stage';
import { useT } from '@/i18n';
import { colors, lift, radius, space, type } from '@/theme/theme';

// A drawn phone top with a lock-screen word card (O2 Welcome, O14 Hard words).
export function LockPhone({ word, translation, highlight = false, height = 270 }: { word: string; translation: string; highlight?: boolean; height?: number }) {
  const t = useT();
  return (
    <View>
      <View style={[styles.phone, { height }]}>
        <View style={styles.island} />
        <Text style={[type.callout, styles.date]}>{t('lockPhone.date')}</Text>
        <Text style={[type.lockClock, styles.ink]}>9:41</Text>
        {/* The lock screen widget as it looks on a phone (Figma W1, V3): the word with its plant stage next to it, then the meaning. No squares. */}
        <View testID="lock-widget" style={[styles.card, highlight && styles.cardOn]}>
          <View style={styles.wordRow}>
            <LangText style={[type.headline, styles.ink, styles.word]} numberOfLines={1} adjustsFontSizeToFit>
              {word}
            </LangText>
            <PlantStage stage={1} size={20} testID="lock-plant" />
          </View>
          <LangText style={[type.callout, styles.muted]} numberOfLines={1}>
            {translation}
          </LangText>
        </View>
      </View>
      <View style={styles.ground} />
    </View>
  );
}

const styles = StyleSheet.create({
  ink: { color: colors.text },
  muted: { color: colors.muted },
  phone: { marginHorizontal: 40, borderTopLeftRadius: 44, borderTopRightRadius: 44, borderWidth: 6, borderBottomWidth: 0, borderColor: colors.text, backgroundColor: colors.chip, alignItems: 'center', paddingTop: space[12], overflow: 'hidden' },
  island: { width: 82, height: 24, borderRadius: radius.pill, backgroundColor: colors.black, marginBottom: space[16] },
  date: { color: colors.text2 },
  card: { alignSelf: 'stretch', marginHorizontal: space[16], marginTop: space[12], padding: space[12], gap: space[4], borderRadius: radius.sheet, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, ...lift, shadowOpacity: 0.08 },
  cardOn: { borderWidth: 2, borderColor: colors.button },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  word: { flexShrink: 1 },
  ground: { height: 1, backgroundColor: colors.line },
});
