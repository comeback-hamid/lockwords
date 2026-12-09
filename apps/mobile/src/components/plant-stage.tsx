import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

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
// `unseen`: the word is not planted yet (SRS and growth, 2026-12-09): a mound of ground, no plant.
type Props = { stage: number; known?: boolean; size?: number; testID?: string; hidden?: boolean; bare?: boolean; unseen?: boolean };

// How much of the circle the plant takes. The flower of the last stages may stick out a little, as on a real pot.
const IN_CIRCLE = 0.8;

// Build 17, item 109 (Hamid: "a real icon: a soft curved mound of ground, in the app's palette, same style as seed /
// sprout / flower / bloom"). Drawn in the plants' own frame (52 × 52, the ground low in it, as in assets/v3-src), so
// it sits where a plant's ground sits and is as big as a plant in a row, in a circle and on a card with no picture.
// It is a drawing, not a PNG: it takes the theme's colors, also in the dark.
const FRAME = '0 0 52 52';
const GROUND = 'M25.6 49.76C36.2 49.76 44.8 47.18 44.8 44C44.8 40.82 36.2 38.24 25.6 38.24C15 38.24 6.4 40.82 6.4 44C6.4 47.18 15 49.76 25.6 49.76Z'; // the ground of every plant stage
const MOUND = 'M11.6 44.2C12.4 37.6 18.4 32.6 25.8 32.6C33.2 32.6 39.2 37.6 40 44.2C40 45.9 33.6 47.3 25.8 47.3C18 47.3 11.6 45.9 11.6 44.2Z';
const MOUND_LIGHT = 'M17.2 39.4C18.9 36.5 22.3 34.9 25.9 35C23.2 36 21 37.9 19.8 40.4C19.2 41.4 16.6 40.6 17.2 39.4Z';
function Soil({ size, testID, label }: { size: number; testID: string; label?: string }) {
  return (
    <Svg testID={`${testID}-soil`} width={size} height={size} viewBox={FRAME} accessible={label !== undefined} accessibilityLabel={label} accessibilityElementsHidden={label === undefined} importantForAccessibility={label === undefined ? 'no' : 'yes'}>
      <Path d={GROUND} fill={colors.soilGround} />
      <Path testID={`${testID}-soil-mound`} d={MOUND} fill={colors.soil} />
      <Path d={MOUND_LIGHT} fill={colors.soilLight} />
      <Circle cx={31.4} cy={40.2} r={1.1} fill={colors.soilLight} />
      <Circle cx={34.6} cy={43.2} r={0.8} fill={colors.soilLight} />
    </Svg>
  );
}

// Build 12 feedback, item 87: next to a word the plant sat low and looked loose. It now stands on a soft cream circle
// as tall as the word's line (`size`), so a row centers the two. `size` is the circle; the plant is drawn inside it.
export function PlantStage({ stage, known = false, size = 24, testID = 'plant-stage', hidden = false, bare = false, unseen = false }: Props) {
  const t = useT();
  if (unseen && !known) {
    const label = hidden ? undefined : t('common.stage.unseen');
    if (bare) return <Soil size={size} testID={testID} label={label} />;
    return (
      <View testID={`${testID}-circle`} style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
        <Soil size={Math.round(size * IN_CIRCLE)} testID={testID} label={label} />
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
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[4] / 2 },
  start: { justifyContent: 'flex-start' },
  oneLine: { flexWrap: 'nowrap', overflow: 'hidden' },
  shrink: { flexShrink: 1, minWidth: 6 },
});
