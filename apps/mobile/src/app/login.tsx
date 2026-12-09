import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { Kai } from '@/kai/kai';
import { useT, type TextKey } from '@/i18n';
import { colors, layout, pure, radius, scheme, space, type } from '@/theme/theme';

const WAYS: { key: 'apple' | 'google' | 'email'; text: TextKey }[] = [
  { key: 'apple', text: 'login.apple' },
  { key: 'google', text: 'login.google' },
  { key: 'email', text: 'login.email' },
];

const ART = 260; // Figma P3: the square
const LOGIN_KAI = 260; // Kai about 140 pt wide inside it (Kai fills about half of its box)
const MARKS = { apple: require('../../assets/profile/apple.svg'), google: require('../../assets/profile/google.svg') };

// Log in (Figma P3), opened from Profile → Save your progress: one illustration, two lines and the three ways in.
// The three ways are not wired yet: signing in with Apple, Google or an email code needs the accounts set up first
// (docs/tech-debt.md). Until then a button says so and changes nothing.
export default function LoginScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, space[16]) }]}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={back} style={styles.back}>
          <Icon name="back" size={24} color={colors.text} />
        </Pressable>
      </View>
      <View style={styles.middle}>
        {/* Figma V3 P3 (6062:15934): Kai says hello in a soft square over the title (the V2 cloud picture is gone). */}
        <View testID="login-kai" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.art}>
          <Kai state="greeting" size={LOGIN_KAI} />
        </View>
        <Text accessibilityRole="header" style={[type.title, styles.ink]}>
          {t('login.title')}
        </Text>
        <Text style={[type.body, styles.text2]}>{t('login.line')}</Text>
      </View>
      <View style={styles.buttons}>
        {WAYS.map(({ key, text }) => (
          <View key={key} accessible accessibilityRole="button" accessibilityLabel={t(text)} accessibilityState={{ disabled: true }} style={[styles.button, key === 'apple' && styles.apple]}>
            {/* Figma P3: each way has its mark in front of the words. */}
            {key === 'email' ? <Icon name="mail" color={colors.text} /> : <Image testID={`login-mark-${key}`} source={MARKS[key]} style={styles.mark} contentFit="contain" />}
            <Text style={[type.button, key === 'apple' ? styles.appleText : styles.ink]}>{t(text)}</Text>
          </View>
        ))}
        <Text style={[type.caption, styles.muted, styles.centerText]}>{t('login.soon')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  topBar: { height: 44, paddingLeft: 2, flexDirection: 'row', alignItems: 'center' },
  back: { width: layout.minTapTarget, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[12], paddingHorizontal: layout.sideMargin },
  art: { width: ART, height: ART, borderRadius: radius.card, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginBottom: space[12] },
  buttons: { paddingHorizontal: layout.sideMargin, gap: space[8] },
  button: { height: layout.buttonHeight, borderRadius: radius.control, flexDirection: 'row', gap: space[8], alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  mark: { width: 20, height: 20 },
  // Sign in with Apple stays black with white text in both modes; on dark it gets the line so it stands off the page.
  apple: { backgroundColor: pure.black, borderColor: scheme === 'dark' ? colors.lineStrong : pure.black },
  ink: { color: colors.text },
  text2: { color: colors.text2 },
  muted: { color: colors.muted },
  appleText: { color: pure.white },
  centerText: { textAlign: 'center', paddingTop: space[4] },
});
