import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { useT } from '@/i18n';
import type { TextKey } from '@/i18n';
import { colors, space } from '@/theme/theme';

// V3 (Figma "Garden stages", page Kai · character): a word's stage is a plant, never a level square.
// 0 = seed (a new word), 1 sprout, 2 young plant, 3 bud, 4 flower, 5 full bloom (learned). Pictures made by
// `npm run icons:v3` from assets/v3-src.
const PICTURES = [
  require('../../assets/stages/stage-0.png'),
  require('../../assets/stages/stage-1.png'),
  require('../../assets/stages/stage-2.png'),
  require('../../assets/stages/stage-3.png'),
  require('../../assets/stages/stage-4.png'),
  require('../../assets/stages/stage-5.png'),
] as const;

const NAMES: TextKey[] = ['common.stage.seed', 'common.stage.sprout', 'common.stage.young', 'common.stage.bud', 'common.stage.flower', 'common.stage.bloom'];

// A stage the server sends can be out of range: below 0 is a seed, above 5 a full bloom. A "Too easy" word is learned.
export const stageOf = (stage: number, known = false): number => (known ? 5 : Math.max(0, Math.min(5, Math.round(stage))));

// `hidden`: not read on its own by a screen reader (the row around it says what it shows).
// `bare`: no circle behind the plant (a row of many tiny plants, or a big picture of a stage).
// `unseen`: the word is not planted yet (SRS and growth, 2026-12-09): a small soil dot, no plant.
type Props = { stage: number; known?: boolean; size?: number; testID?: string; hidden?: boolean; bare?: boolean; unseen?: boolean };

// How much of the circle the plant takes. The flower of the last stages may stick out a little, as on a real pot.
const IN_CIRCLE = 0.8;
const SOIL_WIDE = 0.42;
const SOIL_HIGH = 0.16;

// Build 12 feedback, item 87: next to a word the plant sat low and looked loose. It now stands on a soft cream circle
// as tall as the word's line (`size`), so a row centers the two. `size` is the circle; the plant is drawn inside it.
export function PlantStage({ stage, known = false, size = 24, testID = 'plant-stage', hidden = false, bare = false, unseen = false }: Props) {
  const t = useT();
  if (unseen && !known) {
    // The dot is soil with nothing in it yet: a flat oval, low in its place like the soil of the plants.
    const dot = <View testID={`${testID}-soil`} accessible={!hidden} accessibilityLabel={hidden ? undefined : t('common.stage.unseen')} style={[styles.soil, { width: Math.max(4, Math.round(size * SOIL_WIDE)), height: Math.max(2, Math.round(size * SOIL_HIGH)), borderRadius: size }]} />;
    if (bare) return <View style={[styles.bareSoil, { width: size, height: size }]}>{dot}</View>;
    return (
      <View testID={`${testID}-circle`} style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
        {dot}
      </View>
    );
  }
  const n = stageOf(stage, known);
  const plant = bare ? size : Math.round(size * IN_CIRCLE);
  const picture = (
    <Image
      testID={testID}
      source={PICTURES[n]}
      style={{ width: plant, height: plant }}
      contentFit="contain"
      accessible={!hidden}
      accessibilityLabel={hidden ? undefined : t(NAMES[n])}
    />
  );
  if (bare) return picture;
  return (
    <View testID={`${testID}-circle`} style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
      {picture}
    </View>
  );
}

// Many words in a row (a deck): one small plant per word. `oneLine` never wraps: the plants get smaller instead.
export function PlantRow({ stages, start = false, oneLine = false, size = 16, testID = 'level-square', label }: { stages: number[]; start?: boolean; oneLine?: boolean; size?: number; testID?: string; label?: string }) {
  return (
    <View accessible={label !== undefined} accessibilityLabel={label} style={[styles.row, start && styles.start, oneLine && styles.oneLine]}>
      {stages.map((stage, i) => (
        <View key={i} style={oneLine ? styles.shrink : undefined}>
          <PlantStage stage={stage} unseen={stage < 0} size={size} testID={testID} hidden bare />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.plantCircle },
  soil: { backgroundColor: colors.soil },
  bareSoil: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[4] / 2 },
  start: { justifyContent: 'flex-start' },
  oneLine: { flexWrap: 'nowrap', overflow: 'hidden' },
  shrink: { flexShrink: 1, minWidth: 6 },
});
