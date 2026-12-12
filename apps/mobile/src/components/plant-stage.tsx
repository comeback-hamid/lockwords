import { StyleSheet, View } from 'react-native';

import type { GardenEvent } from '@/garden/event';
import { WordPlant } from '@/garden/word-plant';
import { useT } from '@/i18n';
import type { TextKey } from '@/i18n';
import { space } from '@/theme/theme';

// A word's stage is a plant, never a level square. Since b20 (Lockwords 2.2, "the word garden") it is the guide's
// plant in its terracotta pot on a cream circle, drawn by `WordPlant` (src/garden/word-plant.tsx) from the guide's
// vector data: 0 = seed (a new word), 1 sprout, 2 young plant, 3 bud, 4 flower, 5 full bloom (learned); a word not
// planted yet is the empty pot. The circle is part of the art (the same cream in dark mode), so there is no `bare`.
const NAMES: TextKey[] = ['common.stage.seed', 'common.stage.sprout', 'common.stage.young', 'common.stage.bud', 'common.stage.flower', 'common.stage.bloom'];

/** The smallest plant (the guide checks the art down to 20 pt); a one-line row of many may shrink to `PLANT_MIN_ROW`. */
export const PLANT_MIN = 20;
export const PLANT_MIN_ROW = 16;

// A stage the server sends can be out of range: below 0 is a seed, above 5 a full bloom. A "Too easy" word is learned.
export const stageOf = (stage: number, known = false): number => (known ? 5 : Math.max(0, Math.min(5, Math.round(stage))));

// `hidden`: not read on its own by a screen reader (the row around it says what it shows).
// `unseen`: the word is not planted yet: the empty pot.
// `event`: a fresh practice event (plant, water, grow, back): its clip plays once. Rows at rest never pass one.
type Props = { stage: number; known?: boolean; size?: number; testID?: string; hidden?: boolean; unseen?: boolean; event?: GardenEvent };

export function PlantStage({ stage, known = false, size = 24, testID = 'plant-stage', hidden = false, unseen = false, event }: Props) {
  const t = useT();
  const empty = unseen && !known;
  const label = hidden ? undefined : t(empty ? 'common.stage.unseen' : NAMES[stageOf(stage, known)]);
  return <WordPlant stage={stage} known={known} unseen={empty} event={event} size={Math.max(PLANT_MIN_ROW, size)} label={label} testID={testID} />;
}

// Many words in a row (a deck): one plant per word, 20 pt. `oneLine` never wraps: the plants shrink instead, never
// under 16 pt, each with its circle.
export function PlantRow({ stages, start = false, oneLine = false, size = PLANT_MIN, testID = 'level-square', label }: { stages: number[]; start?: boolean; oneLine?: boolean; size?: number; testID?: string; label?: string }) {
  return (
    <View accessible={label !== undefined} accessibilityLabel={label} style={[styles.row, start && styles.start, oneLine && styles.oneLine]}>
      {stages.map((stage, i) => (
        <View key={i} style={oneLine ? styles.shrink : undefined}>
          <PlantStage stage={stage} unseen={stage < 0} size={Math.max(PLANT_MIN, size)} testID={testID} hidden />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[4] / 2 },
  start: { justifyContent: 'flex-start' },
  oneLine: { flexWrap: 'nowrap', overflow: 'hidden' },
  shrink: { flexShrink: 1, minWidth: PLANT_MIN_ROW },
});
