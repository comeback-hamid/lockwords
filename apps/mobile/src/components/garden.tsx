import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { PlantStage, stageOf } from '@/components/plant-stage';
import { useT } from '@/i18n';
import { colors, decksLook, space, type } from '@/theme/theme';

// "1,000": the same grouping in every phone language, as in Figma.
export const grouped = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// How many words sit at each of the six stages, from lists of word stages (the decks of a plan).
export function gardenCounts(stageLists: number[][]): number[] {
  const counts = [0, 0, 0, 0, 0, 0];
  for (const list of stageLists) for (const stage of list) counts[stageOf(stage)]! += 1;
  return counts;
}

// V3 (Figma "garden · words at each stage", Decks D1 and Profile P1): the six plant stages, the number of words at
// each, and the legend under them. `counts` = seed … full bloom. A screen reader hears one line.
export function Garden({ counts }: { counts: number[] }) {
  const t = useT();
  const n = (i: number) => counts[i] ?? 0;
  const learning = n(1) + n(2) + n(3) + n(4);
  return (
    <View accessible accessibilityLabel={t('garden.spoken', { new: n(0), learning, mastered: n(5) })} style={styles.root}>
      <View style={styles.stages}>
        {[0, 1, 2, 3, 4, 5].map((stage) => (
          <View key={stage} testID="garden-stage" style={styles.stage}>
            <PlantStage stage={stage} size={decksLook.plant} hidden />
            <Text testID="garden-count" numberOfLines={1} style={[type.bodyStrong, styles.ink]}>
              {grouped(n(stage))}
            </Text>
          </View>
        ))}
      </View>
      <StageLegend />
    </View>
  );
}

// The stage legend: New under the seed, Mastered under the full bloom. Nothing under the four middle stages (build 12
// feedback, item 83: the line that joined them and its "Learning" label are gone). The same 40 point slots as the stages.
export function StageLegend() {
  const t = useT();
  return (
    <View style={styles.legend}>
      <View style={styles.slot}>
        <Text numberOfLines={1} style={[type.tab, styles.legendText]}>
          {t('profile.memory.new')}
        </Text>
      </View>
      <View style={styles.middle} />
      <View style={styles.slot}>
        <Text numberOfLines={1} style={[type.tab, styles.legendText]}>
          {t('profile.memory.mastered')}
        </Text>
      </View>
    </View>
  );
}

const SLOT = decksLook.plant;
const styles = StyleSheet.create({
  root: { gap: space[4] / 2 },
  stages: { flexDirection: 'row', justifyContent: 'space-between' },
  stage: { width: SLOT, alignItems: 'center', gap: 2, overflow: 'visible' },
  ink: { color: colors.text },
  legend: { flexDirection: 'row', height: 22 },
  slot: { width: SLOT, alignItems: 'center', paddingTop: space[8], overflow: 'visible' },
  middle: { flex: 1 },
  legendText: { color: colors.text2, textAlign: 'center', width: 70 },
});
