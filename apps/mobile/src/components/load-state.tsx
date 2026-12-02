import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { useT } from '@/i18n';
import { colors, layout, space, type } from '@/theme/theme';

// The quiet loading line and the error + "Try again" block that screens show while they wait for the server.
export function Loading({ label }: { label: string }) {
  return <Text style={[type.callout, styles.muted]}>{label}</Text>;
}

export function LoadError({ message, onRetry }: { message: string; onRetry(): void }) {
  const t = useT();
  return (
    <View style={styles.error}>
      <Text style={[type.callout, styles.muted]}>{message}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.tryAgain')} onPress={onRetry} style={styles.retry}>
        <Text style={[type.calloutMedium, styles.retryLabel]}>{t('common.tryAgain')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted, textAlign: 'center' },
  error: { alignItems: 'center', gap: space[4] },
  retry: { height: layout.minTapTarget, justifyContent: 'center', paddingHorizontal: space[16] },
  retryLabel: { color: colors.greenText, textDecorationLine: 'underline' },
});
