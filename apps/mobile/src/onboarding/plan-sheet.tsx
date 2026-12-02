import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Plan } from '@/api/client';
import { ButtonPrimary } from '@/components/button';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { colors, layout, radius, space, type } from '@/theme/theme';

// Figma O11, the plan pop-up: a sheet over the chat with the whole plan. Only the X closes it. The button at the
// bottom starts the first round, the same as the button under the chat.
export function PlanSheet({ plan, visible, onClose, onPractice }: { plan: Plan; visible: boolean; onClose(): void; onPractice(): void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View testID="plan-sheet" style={styles.root}>
        <View style={styles.top}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} style={styles.close} hitSlop={space[8]}>
            <Icon name="close" color={colors.text} />
          </Pressable>
          <Text accessibilityRole="header" style={[type.bodyStrong, styles.ink]}>
            {t('onboarding.plan.sheetTitle')}
          </Text>
          <View style={styles.spacer} />
        </View>
        <View style={styles.body}>
          <PlanList plan={plan} />
        </View>
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space[16]) }]}>
          <ButtonPrimary label={t('onboarding.plan.practice')} onPress={onPractice} />
        </View>
      </View>
    </Modal>
  );
}

// Stands in for stream C's `PlanView` (`@/decks`) until that is on `v2`: the plan's sentence and its deck names.
function PlanList({ plan }: { plan: Plan }) {
  const t = useT();
  return (
    <ScrollView testID="plan-rows">
      {plan.sentence ? <LangText style={[type.calloutMedium, styles.sentence]}>{plan.sentence}</LangText> : null}
      {plan.decks.map((deck) => (
        <View key={deck.id} style={styles.row}>
          <LangText style={[type.bodyStrong, styles.ink]} numberOfLines={1}>
            {deck.title}
          </LangText>
          <Text style={[type.caption, styles.muted]}>{t('common.words', { count: deck.wordCount })}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  top: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[12], backgroundColor: colors.greenBg },
  close: { width: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  spacer: { width: 32 },
  body: { flex: 1 },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  sentence: { color: colors.greenText, backgroundColor: colors.greenBg, paddingHorizontal: layout.sideMargin, paddingBottom: space[12] },
  row: { height: 64, justifyContent: 'center', gap: 2, paddingHorizontal: layout.sideMargin, borderBottomWidth: 1, borderBottomColor: colors.divider },
  footer: { paddingHorizontal: layout.sideMargin, paddingTop: space[12], borderTopWidth: 1, borderTopColor: colors.divider, backgroundColor: colors.surface },
});
