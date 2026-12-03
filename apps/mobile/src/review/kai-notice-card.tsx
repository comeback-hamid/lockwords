import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { colors, radius, space, type } from '@/theme/theme';

const SIGN = '↻'; // a deck was changed (the sign of the Kai chat's card)

// The "What changed" card of Kai's notice, step 2 (the look of Figma K5, `PlanChangeCard`). Here the server writes
// the lines itself (`changed` of `GET /v1/kai/notice`), so the card shows them as they come.
export function NoticeChangedCard({ lines }: { lines: string[] }) {
  const t = useT();
  return (
    <View testID="plan-change-card" style={styles.card}>
      <Text style={[type.label, styles.muted]}>{t('kai.planChange.title')}</Text>
      {lines.map((line, i) => (
        <View key={i} accessible accessibilityLabel={line} style={styles.row}>
          <Text style={[type.calloutMedium, styles.sign]}>{SIGN}</Text>
          <LangText style={[type.callout, styles.text]}>{line}</LangText>
        </View>
      ))}
      <Text style={[type.caption, styles.muted]}>{t('kai.planChange.kept')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', marginRight: space[24], padding: space[12], gap: space[8], borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space[8] },
  sign: { width: space[16], textAlign: 'center', color: colors.greenText },
  text: { flex: 1, color: colors.text },
  muted: { color: colors.muted },
});
