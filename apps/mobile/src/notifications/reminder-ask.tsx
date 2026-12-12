import { useEffect, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/app-text';
import { ButtonPrimary, TextLink } from '@/components/button';
import { useT } from '@/i18n';
import { Kai } from '@/kai/kai';
import { tell } from '@/platform/dialog';
import { useRound } from '@/review/round-store';
import { colors, layout, radius, sheetShadow, space, type } from '@/theme/theme';

import { supported } from './device';
import { localDay, mayAsk } from './rules';
import { notNow, turnOn, useKept } from './sync';

const KAI = 72;
const WAIT_MS = 1500; // the practice more page and Kai's cheer come first

// Our own small ask before the system's question (feedback item 121): Kai asks, over the practice more page after a
// goal (b20; it was the round card), if he may send one word a day. "Not now" costs nothing: the system's one question is kept for a yes. The Review tab mounts this; it
// reads the round's phase itself, so the round screen knows nothing about it. When it shows: `mayAsk` in rules.ts.
export function ReminderAsk() {
  const round = useRound();
  const kept = useKept();
  const onCard = round.phase === 'more';
  return supported && onCard && mayAsk(kept, localDay(new Date())) ? <Ask /> : null;
}

// Mounted only while the ask is due, so its wait starts with it and ends with it.
function Ask() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!shown) return null;

  const yes = async () => {
    await notNow(); // our card closes first; the system's question comes over the round card
    // The phone does not allow notifications and cannot be asked: we say where to turn them on.
    if ((await turnOn()) === 'blocked') tell(t('notifications.refused.title'), t('notifications.refused.message'));
  };
  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => void notNow()} statusBarTranslucent>
      <View testID="reminder-ask" style={[styles.shade, { paddingBottom: insets.bottom + space[16] }]}>
        <View style={styles.dim} />
        <View style={styles.sheet}>
          <View style={styles.kai}>
            <Kai state="speaking" size={KAI} appear />
          </View>
          <Text style={[type.heading, styles.line]}>{t('notifications.ask.line')}</Text>
          <ButtonPrimary testID="reminder-ask-yes" label={t('notifications.ask.yes')} onPress={() => void yes()} />
          <TextLink label={t('notifications.ask.no')} onPress={() => void notNow()} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: layout.sideMargin },
  dim: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.text, opacity: 0.55 },
  sheet: { borderRadius: radius.card, backgroundColor: colors.surface, paddingHorizontal: space[24], paddingTop: space[16], paddingBottom: space[8], gap: space[12], ...sheetShadow },
  kai: { alignItems: 'center' },
  line: { color: colors.text, textAlign: 'center' },
});
