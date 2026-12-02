import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import type { Memory } from '@/api/client';
import { Text } from '@/components/app-text';
import { useT } from '@/i18n';
import { Kai } from '@/kai/kai';
import { colors, levelColors, type } from '@/theme/theme';

// Figma P1 "Memory diagram": 321 × 150. Five stops on a dashed line, an arc from each stop to the next, each arc
// wider and higher than the one before (the gaps get longer). Under each stop: its level square and its count.
const W = 321;
const H = 150;
const LINE_Y = 78;
const STOPS = [16, 56, 112, 190, 300]; // x of stage 1 … 5
const ARC = 0.35; // an arc's height, as a part of its width
const DOT = 5.5;
const SQUARE = 16;
const KAI_WIDTH = 64;
const COUNT_WIDTH = 44;

// "1 day", "3 days", "1 week", "2 weeks": whole weeks are said as weeks.
export function useGapLabel() {
  const t = useT();
  return (days: number) => (days >= 7 && days % 7 === 0 ? t('profile.memory.weeks', { count: days / 7 }) : t('profile.memory.days', { count: days }));
}

// The picture of spaced repetition on the Profile tab, drawn from `GET /v1/memory`. `width` = the room it has.
export function MemoryDiagram({ memory, width }: { memory: Memory; width: number }) {
  const t = useT();
  const gap = useGapLabel();
  const k = width / W;
  const x = STOPS.map((stop) => stop * k);
  const arcs = x.slice(0, -1).map((from, i) => ({ from, to: x[i + 1]!, rise: (STOPS[i + 1]! - STOPS[i]!) * ARC, days: memory.gapsInDays[i] }));
  const spoken = t('profile.memory.spoken', { counts: memory.byStage.slice(1).join(', ') });
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={spoken} testID="memory-diagram" style={{ width, height: H }}>
      <Svg width={width} height={H}>
        <Line x1={6 * k} x2={(W - 6) * k} y1={LINE_Y} y2={LINE_Y} stroke={colors.lineStrong} strokeWidth={1} strokeDasharray="3 4" />
        {arcs.map((a) => (
          <Path key={a.from} d={`M ${a.from} ${LINE_Y} A ${(a.to - a.from) / 2} ${a.rise} 0 0 1 ${a.to} ${LINE_Y}`} stroke={colors.text} strokeWidth={2} fill="none" />
        ))}
        {x.map((cx, i) => (
          <Circle key={cx} cx={cx} cy={LINE_Y} r={DOT - 1} strokeWidth={2} stroke={i === x.length - 1 ? colors.button : colors.text} fill={i === x.length - 1 ? colors.button : colors.surface} />
        ))}
      </Svg>
      {arcs.map((a) =>
        a.days ? (
          <Text key={a.from} testID="memory-gap" numberOfLines={1} style={[type.labelTag, styles.muted, styles.gap, { left: a.from, width: a.to - a.from, top: LINE_Y - a.rise - 20 }]}>
            {gap(a.days)}
          </Text>
        ) : null,
      )}
      {x.map((cx, i) => {
        const last = i === x.length - 1;
        return (
          <View key={cx} pointerEvents="none" style={[styles.stop, { left: cx - COUNT_WIDTH / 2 }]}>
            <View testID="memory-square" style={[styles.square, { backgroundColor: levelColors[i + 1] }]} />
            <Text testID="memory-count" style={[type.captionStrong, last ? styles.green : styles.ink]}>
              {memory.byStage[i + 1] ?? 0}
            </Text>
          </View>
        );
      })}
      <Text style={[type.labelTag, styles.green, styles.learned]}>{t('profile.memory.learned')}</Text>
      {/* Kai waits at the last stop: the long-term memory. */}
      <View pointerEvents="none" style={styles.kai}>
        <Kai size={KAI_WIDTH} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ink: { color: colors.text },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
  gap: { position: 'absolute', textAlign: 'center' },
  stop: { position: 'absolute', top: LINE_Y + 16, width: COUNT_WIDTH, alignItems: 'center', gap: 4 },
  square: { width: SQUARE, height: SQUARE, borderRadius: 4 },
  learned: { position: 'absolute', right: 0, top: H - 16 },
  kai: { position: 'absolute', right: 0, top: 0 },
});
