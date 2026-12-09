import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { Icon } from '@/components/icon';
import { useT, type TextKey } from '@/i18n';
import { Kai } from '@/kai/kai';
import { saveCommitment, type CommitDays } from '@/onboarding/commitment';
import { colors, layout, radius, sheetShadow, space, type } from '@/theme/theme';

// O14b, the commitment (V3; docs/product.md 7.0): after the Day 1 card, "Commit to 5, 10 or 15 days", on the plain
// screen (no card, no progress bar, Undo or speaker). Asked once: the round opens it only when it was never answered.
// Commit and "Not now" both go back to the Review tab (the paywall comes here later; none yet).
// Figma O14b: Kai 156 tall; the Kai box is 28 wide for 20 tall, so this width gives that height.
const KAI = Math.round((156 * 28) / 20);
const GOAL = 54;
const SIDE = 44; // Figma: the 305 wide block, 16 + 28 from each side
const GOALS: { days: CommitDays; name: TextKey }[] = [
  { days: 5, name: 'onboarding.commit.five' },
  { days: 10, name: 'onboarding.commit.ten' },
  { days: 15, name: 'onboarding.commit.fifteen' },
];

export default function CommitScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [days, setDays] = useState<CommitDays>(10);
  const [busy, setBusy] = useState(false);
  // Back to the Review tab under it; a page opened alone (a web reload) opens the tab.
  const leave = () => (router.canGoBack?.() === false ? router.replace('/(tabs)/review') : router.back());
  const done = async (goal: CommitDays | null) => {
    if (busy) return;
    setBusy(true);
    try {
      await saveCommitment(goal);
    } finally {
      leave();
    }
  };
  return (
    <View testID="commit-root" style={[styles.root, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, space[16]) }]}>
      <View style={styles.top}>
        <Kai state="celebrate" size={KAI} appear />
        <Text accessibilityRole="header" style={[type.handTitle, styles.title]}>
          {t('onboarding.commit.title')}
        </Text>
        <Text style={[type.body, styles.line]}>{t('onboarding.commit.line')}</Text>
      </View>
      <View accessibilityRole="radiogroup" style={styles.goals}>
        {GOALS.map((g) => {
          const on = g.days === days;
          const label = t(g.name);
          return (
            <Pressable key={g.days} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-selected={on} onPress={() => setDays(g.days)} style={[styles.goal, on && styles.goalOn]}>
              {on ? <Icon name="check" size={24} color={colors.greenText} /> : null}
              <Text style={[type.button, on ? styles.goalTextOn : styles.goalText]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.bottom}>
        <ButtonPrimary label={t('onboarding.commit.button', { n: days })} onPress={() => void done(days)} disabled={busy} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('onboarding.commit.notNow')} onPress={() => void done(null)} disabled={busy} style={styles.notNow} hitSlop={4}>
          <Text style={[type.button, styles.notNowText]}>{t('onboarding.commit.notNow')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Figma O14b: one block in the middle of the screen, 12 pt between every part.
  root: { flex: 1, justifyContent: 'center', backgroundColor: colors.canvas, paddingHorizontal: SIDE, gap: space[12] },
  top: { alignItems: 'center', gap: space[12] },
  title: { color: colors.greenText, textAlign: 'center' },
  line: { color: colors.text2, textAlign: 'center' },
  goals: { gap: space[12] },
  // Figma Quiz option: 54 tall, white with the sheet shadow; picked = mint with a 2 pt forest edge and a check.
  goal: { minHeight: GOAL, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[8], paddingHorizontal: space[16], borderRadius: radius.control, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.surface, ...sheetShadow },
  goalOn: { borderColor: colors.button, backgroundColor: colors.greenBg },
  goalText: { color: colors.text },
  goalTextOn: { color: colors.greenText },
  bottom: { gap: space[12] },
  notNow: { height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  notNowText: { color: colors.button }, // Figma Button/Quiet: forest text
});
