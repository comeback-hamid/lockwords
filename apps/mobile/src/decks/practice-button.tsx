import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { track } from '@/analytics';
import { ButtonPrimary } from '@/components/button';
import { useT } from '@/i18n';
import { layout, space } from '@/theme/theme';

// b20-practice-tab-names (Hamid, 2026-12-12): learners looked for a practice button inside a deck. This one floats at
// the bottom of My plan and of a deck page and opens the Practice tab (its route is still /review). It never starts
// "this deck only": practice follows the plan's order. `bottom`: the room under it (the iOS tab bar, the safe area).
export const PRACTICE_GAP = space[12];
// The room a list keeps under its last row so the row can scroll fully above the button.
export const practiceRoom = (bottom: number) => bottom + layout.buttonHeight + space[24];

export function PracticeButton({ from, bottom }: { from: 'plan' | 'deck'; bottom: number }) {
  const t = useT();
  const router = useRouter();
  return (
    <View testID="practice-button-wrap" pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <ButtonPrimary
        testID="practice-button"
        label={t('common.practice')}
        onPress={() => {
          track('practice_button_tapped', { from });
          router.navigate('/(tabs)/review');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: layout.sideMargin, right: layout.sideMargin },
});
