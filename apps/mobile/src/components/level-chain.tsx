import { StyleSheet, View } from 'react-native';

import { useT } from '@/i18n';
import { colors, levelColor, space } from '@/theme/theme';

// Figma: progress is a chain of level squares, one per word, shaded by the word's level. Never a bar.
// `start`: the squares begin at the left (in a list row); without it they are centered.
// `oneLine`: never a second row; the squares get narrower when a deck has many words (the deck page, Figma D3).
// `colorOf`: another color rule than the level's own (the deck page: a word never reviewed is gray).
export function LevelChain({ stages, start = false, oneLine = false, colorOf = levelColor }: { stages: number[]; start?: boolean; oneLine?: boolean; colorOf?: (stage: number) => string }) {
  const t = useT();
  return (
    <View style={[styles.chain, start && styles.start, oneLine && styles.oneLine]} accessibilityLabel={t('common.wordsCount', { n: stages.length })}>
      {stages.map((stage, i) => (
        <View key={i} testID="level-square" style={[styles.square, oneLine && styles.shrink, { backgroundColor: colorOf(stage) }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chain: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[4] },
  start: { justifyContent: 'flex-start' },
  oneLine: { flexWrap: 'nowrap', overflow: 'hidden' },
  shrink: { flexShrink: 1 },
  square: { width: 10, height: 10, borderRadius: 2, borderWidth: 1, borderColor: colors.divider },
});
