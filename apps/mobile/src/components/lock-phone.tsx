import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { LangText } from '@/components/lang-text';
import { PlantStage } from '@/components/plant-stage';
import { useT } from '@/i18n';
import { colors, lockScreen, radius, space, type } from '@/theme/theme';

// A drawn phone top with a lock-screen word card (Figma V3 O0b "Phone peek": the dark green lock screen; O14 Hard words).
// `stage`: the word's plant stage next to it (O0b shows a seed).
// `whole` (build 12 feedback, item 80): the whole phone, small, with all four corners round and the home bar; without
// it the phone is as wide as its place and cut straight at the bottom (the widget pages).
export function LockPhone({ word, translation, highlight = false, height = 270, width, stage = 1, whole = false }: { word: string; translation: string; highlight?: boolean; height?: number; width?: number; stage?: number; whole?: boolean }) {
  const t = useT();
  return (
    <View>
      <View testID="lock-screen" style={[styles.phone, { height }, whole && styles.whole, width ? { width } : null]}>
        <Text style={[whole ? type.caption : type.callout, styles.date]}>{t('lockPhone.date')}</Text>
        <Text style={[type.lockClock, styles.clock, whole && styles.clockSmall]}>9:41</Text>
        {/* The lock screen widget as it looks on a phone (Figma W1, V3): the word with its plant stage next to it, then the meaning. No squares. */}
        <View testID="lock-widget" style={[styles.card, whole && styles.cardSmall, highlight && styles.cardOn]}>
          <View style={styles.wordRow}>
            <LangText style={[whole ? type.bodyStrong : type.headline, styles.clock, styles.word]} numberOfLines={1} adjustsFontSizeToFit>
              {word}
            </LangText>
            <PlantStage stage={stage} size={20} testID="lock-plant" bare />
          </View>
          <LangText style={[whole ? type.caption : type.callout, styles.date]} numberOfLines={1}>
            {translation}
          </LangText>
        </View>
        {whole ? <View testID="lock-home-bar" style={styles.homeBar} /> : null}
      </View>
    </View>
  );
}

const PHONE_FRAME = 8;

const styles = StyleSheet.create({
  // Figma O0b: a thick dark frame on every side; the top corners are round, the bottom is cut straight.
  phone: { borderTopLeftRadius: 44, borderTopRightRadius: 44, borderWidth: PHONE_FRAME, borderColor: lockScreen.frame, backgroundColor: lockScreen.screen, alignItems: 'center', paddingTop: space[32], overflow: 'hidden' },
  whole: { borderRadius: 36, paddingTop: space[24] },
  clockSmall: { fontSize: 44, lineHeight: 50 },
  cardSmall: { alignSelf: 'stretch', minWidth: 0, marginHorizontal: space[12], marginTop: space[24], paddingHorizontal: space[12], paddingVertical: space[8] },
  homeBar: { position: 'absolute', bottom: space[8], alignSelf: 'center', width: 56, height: 4, borderRadius: radius.pill, backgroundColor: lockScreen.muted },
  date: { color: lockScreen.muted },
  clock: { color: lockScreen.text },
  card: { alignSelf: 'flex-start', minWidth: '70%', marginHorizontal: space[16], marginTop: space[48], paddingHorizontal: space[16], paddingVertical: space[12], gap: space[4], borderRadius: radius.sheet, backgroundColor: lockScreen.widget },
  cardOn: { borderWidth: 2, borderColor: colors.button },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  word: { flexShrink: 1 },
});
