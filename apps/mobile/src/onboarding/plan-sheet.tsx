import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Plan } from '@/api/client';
import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { Icon } from '@/components/icon';
import { PlanView } from '@/decks';
import { useT } from '@/i18n';
import { colors, layout, radius, space, type } from '@/theme/theme';

// Figma O11, the plan pop-up: a sheet over the chat with the whole plan, drawn by the Decks tab's `PlanView`
// (band, strip, rows; the rows open nothing here). Its texts read the language around it, and the chat gives it the
// plan with one name per deck (`planInOneLanguage`), so every row is one line. Only the X closes it. The button at the
// bottom starts the first round, the same as the button under the chat.
// Space above the sheet's top bar. iOS shows a page sheet as a card below the status bar. Android has no page sheets:
// the Modal fills the screen edge to edge, so the bar would sit under the clock.
export const sheetTop = (statusBar: number, os: string = Platform.OS) => (os === 'android' ? statusBar : 0);

export function PlanSheet({ plan, visible, onClose, onPractice }: { plan: Plan; visible: boolean; onClose(): void; onPractice(): void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const top = sheetTop(insets.top); // the green bar goes on behind the clock
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View testID="plan-sheet" style={styles.root}>
        <View style={[styles.top, { height: TOP_BAR + top, paddingTop: top }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} style={styles.close} hitSlop={space[8]}>
            <Icon name="close" color={colors.text} />
          </Pressable>
          <Text accessibilityRole="header" style={[type.bodyStrong, styles.ink]}>
            {t('onboarding.plan.sheetTitle')}
          </Text>
          <View style={styles.spacer} />
        </View>
        <View style={styles.body}>
          <PlanView plan={plan} />
        </View>
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space[16]) }]}>
          <ButtonPrimary label={t('onboarding.plan.practice')} onPress={onPractice} />
        </View>
      </View>
    </Modal>
  );
}

const TOP_BAR = 56;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[12], backgroundColor: colors.greenBg },
  close: { width: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  spacer: { width: 32 },
  body: { flex: 1 },
  ink: { color: colors.text },
  footer: { paddingHorizontal: layout.sideMargin, paddingTop: space[12], borderTopWidth: 1, borderTopColor: colors.divider, backgroundColor: colors.surface },
});
