import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { LangText } from '@/components/lang-text';
import { PlantStage } from '@/components/plant-stage';
import { useT } from '@/i18n';
import { colors, lockScreen, radius, space, type } from '@/theme/theme';

// A drawn phone top with a lock-screen word card (Figma V3 O0b "Phone peek": the dark green lock screen; O14 Hard words).
// `stage`: the word's plant stage next to it (O0b shows a seed).
export function LockPhone({ word, translation, highlight = false, height = 270, stage = 1 }: { word: string; translation: string; highlight?: boolean; height?: number; stage?: number }) {
  const t = useT();
  return (
    <View>
      <View testID="lock-screen" style={[styles.phone, { height }]}>
        <Text style={[type.callout, styles.date]}>{t('lockPhone.date')}</Text>
        <Text style={[type.lockClock, styles.clock]}>9:41</Text>
        {/* The lock screen widget as it looks on a phone (Figma W1, V3): the word with its plant stage next to it, then the meaning. No squares. */}
        <View testID="lock-widget" style={[styles.card, highlight && styles.cardOn]}>
          <View style={styles.wordRow}>
            <LangText style={[type.headline, styles.clock, styles.word]} numberOfLines={1} adjustsFontSizeToFit>
              {word}
            </LangText>
            <PlantStage stage={stage} size={20} testID="lock-plant" bare />
          </View>
          <LangText style={[type.callout, styles.date]} numberOfLines={1}>
            {translation}
          </LangText>
        </View>
      </View>
    </View>
  );
}

const PHONE_FRAME = 8;

const styles = StyleSheet.create({
  // Figma O0b: a thick dark frame on every side; the top corners are round, the bottom is cut straight.
  phone: { borderTopLeftRadius: 44, borderTopRightRadius: 44, borderWidth: PHONE_FRAME, borderColor: lockScreen.frame, backgroundColor: lockScreen.screen, alignItems: 'center', paddingTop: space[32], overflow: 'hidden' },
  date: { color: lockScreen.muted },
  clock: { color: lockScreen.text },
  card: { alignSelf: 'flex-start', minWidth: '70%', marginHorizontal: space[16], marginTop: space[48], paddingHorizontal: space[16], paddingVertical: space[12], gap: space[4], borderRadius: radius.sheet, backgroundColor: lockScreen.widget },
  cardOn: { borderWidth: 2, borderColor: colors.button },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  word: { flexShrink: 1 },
});
