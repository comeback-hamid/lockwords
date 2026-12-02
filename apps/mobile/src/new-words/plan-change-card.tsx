import { StyleSheet, View } from 'react-native';

import type { KaiPlanChanged } from '@/api/client';
import { Text } from '@/components/app-text';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { colors, radius, space, type } from '@/theme/theme';

import { titleList } from './plan-change';

// Figma K5: the "What changed" card under Kai's "I changed your plan" line. One row per kind of change, then the
// line that started decks did not change. Deck titles are in the language being learned; the rest is app text.
export function PlanChangeCard({ card }: { card: KaiPlanChanged }) {
  const t = useT();
  const rows: { key: string; sign: string; tone: 'green' | 'red'; text: string }[] = [
    ...(card.added.length ? [{ key: 'added', sign: '+', tone: 'green' as const, text: t('kai.planChange.added', { count: card.added.length, titles: titleList(card.added) }) }] : []),
    ...(card.harder ? [{ key: 'harder', sign: '↑', tone: 'green' as const, text: t('kai.planChange.harder', { count: card.harder }) }] : []),
    ...(card.changed ? [{ key: 'changed', sign: '↻', tone: 'green' as const, text: t('kai.planChange.changed', { count: card.changed }) }] : []),
    ...(card.removed.length ? [{ key: 'removed', sign: '−', tone: 'red' as const, text: t('kai.planChange.removed', { titles: titleList(card.removed) }) }] : []),
  ];
  return (
    <View testID="plan-change-card" style={styles.card}>
      <Text style={[type.label, styles.muted]}>{t('kai.planChange.title')}</Text>
      {rows.map((row) => (
        <View key={row.key} testID={`plan-change-${row.key}`} accessible accessibilityLabel={row.text} style={styles.row}>
          <Text style={[type.calloutMedium, styles.sign, row.tone === 'red' ? styles.red : styles.green]}>{row.sign}</Text>
          <LangText style={[type.callout, styles.text]}>{row.text}</LangText>
        </View>
      ))}
      <Text style={[type.caption, styles.muted]}>{t('kai.planChange.kept')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', marginRight: space[24], padding: space[12], gap: space[8], borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space[8] },
  sign: { width: space[16], textAlign: 'center' },
  text: { flex: 1, color: colors.text },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
  red: { color: colors.hard },
});
