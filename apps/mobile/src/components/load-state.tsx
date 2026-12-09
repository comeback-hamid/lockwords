import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { useT } from '@/i18n';
import { Kai } from '@/kai/kai';
import { colors, layout, space, type } from '@/theme/theme';

// The quiet loading line and the error + "Try again" block that screens show while they wait for the server.
export function Loading({ label }: { label: string }) {
  return <Text style={[type.callout, styles.muted]}>{label}</Text>;
}

// `withKai`: a whole page that did not load (a tab, a deck). Kai is there with a kind line. A chat that already has
// Kai in its header keeps the short form.
export function LoadError({ message, onRetry, withKai = false }: { message: string; onRetry(): void; withKai?: boolean }) {
  const t = useT();
  return (
    <View style={styles.error}>
      {/* Never a bare line: Kai is there, says what happened, and what to try. */}
      {withKai ? <Kai state="offline" size={112} /> : null}
      <Text style={[type.callout, withKai ? styles.ink : styles.muted]}>{message}</Text>
      {withKai ? <Text style={[type.caption, styles.muted]}>{t('common.loadHint')}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.tryAgain')} onPress={onRetry} style={styles.retry}>
        {/* A thin line of its own: iOS drew the font's underline as a thick, broken bar. */}
        <View testID="link-line" style={styles.retryLine}>
          <Text style={[type.calloutMedium, styles.retryLabel]}>{t('common.tryAgain')}</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted, textAlign: 'center' },
  ink: { color: colors.text, textAlign: 'center' },
  error: { alignItems: 'center', gap: space[4] },
  retry: { height: layout.minTapTarget, justifyContent: 'center', paddingHorizontal: space[16] },
  retryLabel: { color: colors.greenText },
  retryLine: { borderBottomWidth: 1, borderBottomColor: colors.greenText },
});
