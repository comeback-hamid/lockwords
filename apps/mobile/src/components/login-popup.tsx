import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { Kai, kaiSizeFor } from '@/kai/kai';
import { colors, layout, radius, sheetShadow, space, type } from '@/theme/theme';

const KAI = kaiSizeFor(100);
const KAI_BOX = 120;

// The card in the middle of a dimmed screen, for the two log in questions (Figma V3: P3g "Use your saved progress?",
// LA the daily pop-up). With `kai` Kai says hello in a soft square above the title (LA).
export function LoginPopup({ testID, kai = false, title, body, yes, no, onYes, onNo }: { testID: string; kai?: boolean; title: string; body: string; yes: string; no: string; onYes(): void; onNo(): void }) {
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onNo} statusBarTranslucent>
      <View testID={testID} style={styles.shade}>
        <View style={styles.dim} />
        <View accessibilityViewIsModal style={styles.card}>
          {kai ? (
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.kai}>
              <Kai state="greeting" size={KAI} />
            </View>
          ) : null}
          <Text accessibilityRole="header" style={[type.heading, styles.center, styles.ink]}>
            {title}
          </Text>
          <Text style={[type.body, styles.center, styles.muted]}>{body}</Text>
          <ButtonPrimary testID={`${testID}-yes`} label={yes} onPress={onYes} />
          {kai ? (
            <Pressable accessibilityRole="button" accessibilityLabel={no} onPress={onNo} style={styles.quiet}>
              <Text style={[type.bodyStrong, styles.muted]}>{no}</Text>
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel={no} onPress={onNo} style={styles.secondary}>
              <Text style={[type.button, styles.ink]}>{no}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1, justifyContent: 'center', paddingHorizontal: layout.sideMargin },
  dim: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.text, opacity: 0.45 },
  card: { borderRadius: radius.card, backgroundColor: colors.surface, paddingHorizontal: space[24], paddingTop: space[24], paddingBottom: space[16], gap: space[12], alignItems: 'stretch', ...sheetShadow },
  kai: { alignSelf: 'center', width: KAI_BOX, height: KAI_BOX, borderRadius: radius.card, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  center: { textAlign: 'center' },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  secondary: { height: layout.buttonHeight, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, ...sheetShadow },
  quiet: { minHeight: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
});
