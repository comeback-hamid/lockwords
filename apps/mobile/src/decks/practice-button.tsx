import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { track } from '@/analytics';
import { ButtonPrimary } from '@/components/button';
import { useT } from '@/i18n';
import { askPracticeStart } from '@/practice/start-ask';
import { colors, layout, space } from '@/theme/theme';

// b20-practice-tab-names (Hamid, 2026-12-12): learners looked for a practice button inside a deck. This one sits at
// the bottom of My plan and of a deck page and opens the Practice tab (its route is still /review). It never starts
// "this deck only": practice follows the plan's order. `bottom`: the room under it (the iOS tab bar, the safe area).
// Next update (Hamid, 2026-12-14, build 25):
// - The button starts the practice at once: it asks for a start (src/practice/start-ask.ts), and the Practice tab then
//   starts a new session when it stands on the practice more page or on "See you tomorrow". Before, the button only
//   opened the tab, and the learner had to tap one more button there.
// - "The Practice button covers a deck row": the button floated over the list, and the row behind it showed around it.
//   Now it sits on a panel in the page's colour that goes down to the bottom of the screen, so a row ends cleanly at
//   the panel's top edge and nothing reads through or under the button.
export const PRACTICE_GAP = space[12];
const PANEL_TOP = space[12]; // the panel's room above the button
// The room a list keeps under its last row so the row can scroll fully above the panel.
export const practiceRoom = (bottom: number) => bottom + layout.buttonHeight + PANEL_TOP + space[16];

export function PracticeButton({ from, bottom }: { from: 'plan' | 'deck'; bottom: number }) {
  const t = useT();
  const router = useRouter();
  return (
    <View testID="practice-button-wrap" style={[styles.wrap, { paddingBottom: bottom }]}>
      <ButtonPrimary
        testID="practice-button"
        label={t('common.practice')}
        onPress={() => {
          track('practice_button_tapped', { from });
          askPracticeStart();
          router.navigate('/(tabs)/review');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: PANEL_TOP, paddingHorizontal: layout.sideMargin, backgroundColor: colors.canvas },
});
