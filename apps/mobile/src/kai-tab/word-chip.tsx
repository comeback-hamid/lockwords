import { StyleSheet, View } from 'react-native';

import { LangText } from '@/components/lang-text';
import { PlantStage } from '@/components/plant-stage';
import { plainText } from '@/components/chat/kai-text';
import { colors, radius, space, type } from '@/theme/theme';

// Figma V3 A6: when Kai opens from a review card, a chip under Kai's line says which word: its seed (the plant at the
// word's stage), the word, and its translation.
const SEED = 20;
export function WordChip({ word, translation, stage = 0 }: { word: string; translation?: string | null; stage?: number }) {
  return (
    <View testID="kai-word-chip" accessible accessibilityLabel={translation ? `${word}, ${translation}` : word} style={styles.chip}>
      <PlantStage stage={stage} size={SEED} testID="kai-word-chip-seed" />
      <LangText style={[type.headlineSmall, styles.word]}>{plainText(word)}</LangText>
      {translation ? <LangText style={[type.callout, styles.translation]}>{plainText(translation)}</LangText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space[8], paddingHorizontal: space[16], paddingVertical: space[12], borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  word: { color: colors.text },
  translation: { color: colors.muted },
});
