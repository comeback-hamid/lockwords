import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Text } from '@/components/app-text';
import { useT } from '@/i18n';
import { useSessionClock } from '@/practice/session';
import { colors, space, type } from '@/theme/theme';

// A round clock (Hamid, 2026-12-13): an outlined face and, inside it, a disc that fills clockwise from 12 o'clock.
const SIZE = space[24];
const C = SIZE / 2;
const LINE = SIZE / 12; // the outline, 2 pt at 24
const FACE_R = C - LINE / 2;
const R = C - LINE * 2; // the inner disc, a small gap inside the outline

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

// b20-practice-minutes (specs/review/mobile, "The practice clock"); the look by Hamid, 2026-12-13: the left of the
// practice screen's top row. A small round clock: the outlined face, and inside it a disc that fills clockwise from 12
// o'clock to a full circle at the learner's minutes (4:00), next to the time from 0:00. The disc is full and the time
// stops at the goal. The row is one element: a screen reader hears whole minutes: "2 of 4 minutes".
export function ClockRow() {
  const t = useT();
  const { seconds, goal } = useSessionClock();
  const share = goal ? seconds / goal : 0;
  return (
    <View testID="practice-clock" accessible accessibilityLabel={t('review.clock.spoken', { done: Math.floor(seconds / 60), goal: Math.round(goal / 60) })} style={styles.row}>
      <View testID="practice-circle" accessibilityValue={{ min: 0, max: goal, now: seconds }}>
        <Svg width={SIZE} height={SIZE}>
          <Circle testID="practice-clock-face" cx={C} cy={C} r={FACE_R} fill={colors.surface} stroke={colors.text} strokeWidth={LINE} />
          <Circle cx={C} cy={C} r={R} fill={colors.chip} />
          {share >= 1 ? (
            <Circle testID="practice-clock-full" cx={C} cy={C} r={R} fill={colors.button} />
          ) : share > 0 ? (
            <Path testID="practice-clock-fill" d={arc(share)} fill={colors.button} />
          ) : null}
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
