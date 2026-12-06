import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { useT } from '@/i18n';
import { colors, space, type } from '@/theme/theme';

// Contract 13b: a sentence that counted as today's review of the word (the same as a Got it swipe). Under Kai's answer.
export function ReviewLine({ word }: { word: string }) {
  const t = useT();
  return (
    <View testID="kai-review-line" style={styles.row}>
      <Icon name="check" size={16} color={colors.greenText} />
      <Text style={[type.caption, styles.green]}>{t('kai.tab.reviewCounted', { word })}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingLeft: space[4] },
  green: { color: colors.greenText },
});
