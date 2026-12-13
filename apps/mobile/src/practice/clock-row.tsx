import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Text } from '@/components/app-text';
import { useT } from '@/i18n';
import { MINUTE_S, useSessionClock } from '@/practice/session';
import { colors, paper, space, type } from '@/theme/theme';

const SIZE = 22;
const R = 9;
const C = SIZE / 2;

// "m:ss": the clock counts up, never down.
export const clockText = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// The arc of a circle that fills clockwise from the top (share 0..1).
function arc(share: number): string {
  if (share <= 0) return '';
  const a = Math.min(share, 0.9999) * 2 * Math.PI;
  const x = C + R * Math.sin(a);
  const y = C - R * Math.cos(a);
  return `M${C} ${C} L${C} ${C - R} A${R} ${R} 0 ${a > Math.PI ? 1 : 0} 1 ${x} ${y} Z`;
}

// b20-practice-minutes (specs/review/mobile, "The practice clock"): the left of the practice screen's top row. A small
// circle that fills clockwise and the clock from 0:00 to the learner's minutes (4:00). The circle is full and the clock
// stops at the goal. The row is one element: a screen reader hears whole minutes: "2 of 4 minutes" (the learner's minutes, also with a short dev minute).
export function ClockRow() {
  const t = useT();
  const { seconds, goal } = useSessionClock();
  const share = goal ? seconds / goal : 0;
  return (
    <View testID="practice-clock" accessible accessibilityLabel={t('review.clock.spoken', { done: Math.floor(seconds / MINUTE_S), goal: Math.round(goal / MINUTE_S) })} style={styles.row}>
      <View testID="practice-circle" accessibilityValue={{ min: 0, max: goal, now: seconds }}>
        <Svg width={SIZE} height={SIZE}>
          <Circle cx={C} cy={C} r={R} fill={paper.sunk} />
          {share >= 1 ? <Circle cx={C} cy={C} r={R} fill={colors.button} /> : <Path d={arc(share)} fill={colors.button} />}
        </Svg>
      </View>
      <Text style={[type.bodyStrong, styles.time]}>
        {clockText(seconds)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[8] },
  time: { color: colors.text, fontVariant: ['tabular-nums'] },
});
